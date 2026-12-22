import {HttpException} from '@nestjs/common'
import {randomUUID,createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {setTimeout as pause} from 'node:timers/promises'
import {type PrismaClient,type Prisma,type Booking,type Quote,type QuoteNight} from '@prisma/client'
import {fail,envelope} from './identity.js'
import {rank,validate} from './catalog.js'

type Tx=Prisma.TransactionClient
type Offer={contextId:string,contextRevision:number,roomId:string,stayId:string|null,expectedStayRevision:number|null}
type Order={quoteId:string,contextRevision:number,acceptedPolicyVersion:number}
type Snapshot=Quote&{quoteNight:QuoteNight[]}
type Policy={cancelPending:boolean,cancelConfirmed:boolean,cancelBeforeLocalTime:string}
export const nights={quoteNight:{orderBy:{date:'asc'}}} as const
export const detail={weatherWatch:{select:{id:true}},roomType:{select:{hotel:{select:{location:{select:{timezone:true}}}}}}} as const
type Row=Prisma.BookingGetPayload<{include:typeof detail}>
const day=(date:Date)=>date.toISOString().slice(0,10)
const localDay=(now:Date,timeZone:string)=>new Intl.DateTimeFormat('sv-SE',{timeZone}).format(now)
const missing=():never=>fail(404,'NOT_FOUND')
const unavailable=():never=>fail(409,'AVAILABILITY_CHANGED')
export async function clock(tx:Tx){
  const [row]=await tx.$queryRaw<{now:Date}[]>`SELECT clock_timestamp() AS now`
  return row.now
}
export async function transaction<T>(db:PrismaClient,work:(tx:Tx)=>Promise<T>):Promise<T>{
  for(let attempt=0;;attempt++){
    try{return await db.$transaction(work,{isolationLevel:'ReadCommitted',maxWait:3000,timeout:12000})}
    catch(e:any){
      if(e instanceof HttpException)throw e
      const code=e.meta?.code??e.meta?.driverAdapterError?.cause?.originalCode
      if(attempt>=2||!(e.code==='P2034'||['40001','40P01'].includes(code)))fail(503,'SERVICE_UNAVAILABLE')
      await pause((attempt+1)*25+Math.random()*40)
    }
  }
}
export function checkKey(key:string){
  if(typeof key!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(key))fail(400,'INVALID_INPUT')
}
export function mutate(db:PrismaClient,ownerId:string,operation:string,key:string,input:object,run:(tx:Tx)=>Promise<ReturnType<typeof envelope>>){
  checkKey(key)
  const requestHash=createHash('sha256').update(operation+JSON.stringify(input,Object.keys(input).sort())).digest('hex')
  return transaction(db,async tx=>{
    const scope={ownerId,operation,key}
    await tx.requestKey.createMany({data:[{...scope,requestHash,state:'PROCESSING'}],skipDuplicates:true})
    await tx.$queryRaw`SELECT state FROM request_key WHERE owner_id=${ownerId}::uuid AND operation=${operation} AND key=${key} FOR UPDATE`
    const where={ownerId_operation_key:scope}
    const record=await tx.requestKey.findUniqueOrThrow({where})
    if(record.requestHash!==requestHash)fail(409,'IDEMPOTENCY_CONFLICT')
    if(record.responseJson)return record.responseJson
    const result=await run(tx)
    await tx.requestKey.update({where,data:{state:'SUCCEEDED',resourceId:(result.data as {id:string}).id,responseJson:result as Prisma.InputJsonValue}})
    return result
  })
}
async function lockScope(tx:Tx,ownerId:string,b:Offer,usedId?:string){
  const [ctx]=await tx.$queryRaw<{revision:number,criteria:unknown,expires_at:Date}[]>`SELECT revision,criteria,expires_at FROM search_context
    WHERE id=${b.contextId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`
  if(!ctx)return missing()
  let active=false,badStay=false
  if(b.stayId){
    const [stay]=await tx.$queryRaw<{revision:number,criteria:unknown}[]>`SELECT revision,criteria FROM stay
      WHERE id=${b.stayId}::uuid AND owner_id=${ownerId}::uuid AND deleted_at IS NULL FOR UPDATE`
    if(!stay)return missing()
    active=!!await tx.booking.count({where:{stayId:b.stayId,status:{in:['PENDING','CONFIRMED']}}})
    badStay=stay.revision!==b.expectedStayRevision||!equal(stay.criteria,ctx.criteria)
  }
  if(usedId){
    await tx.$queryRaw`SELECT id FROM quote WHERE id=${usedId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`
    if(await tx.booking.count({where:{quoteId:usedId}}))fail(409,'QUOTE_USED')
  }
  if(badStay)fail(409,'VERSION_STALE')
  if(active)fail(409,'ACTIVE_BOOKING_EXISTS')
  if(ctx.revision!==b.contextRevision)fail(409,'CONTEXT_STALE')
  const c=ctx.criteria
  validate(c)
  return {c,expires:ctx.expires_at}
}
async function lockStock(tx:Tx,roomId:string,start:Date,end:Date){
  await tx.$queryRaw`SELECT id FROM room_type WHERE id=${roomId}::uuid FOR UPDATE`
  await tx.$queryRaw`SELECT date FROM rate_day WHERE room_id=${roomId}::uuid AND date>=${start} AND date<${end} ORDER BY date FOR UPDATE`
  await tx.$queryRaw`SELECT date FROM inventory_day WHERE room_id=${roomId}::uuid AND date>=${start} AND date<${end} ORDER BY date FOR UPDATE`
}
export function quoteView(q:Snapshot){
  const {id,roomId,stayId,stayRevision,contextId,contextRevision,criteriaSnapshot:criteria,policySnapshot:policy}=q
  const issuedAt=q.issuedAt.toISOString()
  const price={currency:'VND',includesTaxAndFees:'YES',pricedAt:issuedAt,totalVnd:Number(q.totalVnd),
    nights:q.quoteNight.map(n=>({date:day(n.date),baseVnd:Number(n.baseVnd),feeVnd:Number(n.feeVnd),taxVnd:Number(n.taxVnd),
      totalVnd:Number(n.baseVnd+n.feeVnd+n.taxVnd),rateVersion:n.rateVersion}))}
  return {id,roomId,stayId,stayRevision,contextId,contextRevision,criteria,policy,price,issuedAt,expiresAt:q.expiresAt.toISOString(),holdsInventory:'NO',demo:true}
}
export async function issue(tx:Tx,ownerId:string,b:Offer){
  if((b.stayId===null)!==(b.expectedStayRevision===null))fail(400,'INVALID_INPUT')
  const {c,expires}=await lockScope(tx,ownerId,b)
  const {roomId,contextId,contextRevision,stayId,expectedStayRevision:stayRevision}=b
  const checkIn=new Date(c.checkIn),checkOut=new Date(c.checkOut)
  await lockStock(tx,roomId,checkIn,checkOut)
  const loc=await tx.location.findUnique({where:{id:c.locationId}})
  const card=(await rank(tx,c)).find(item=>item.room.id===roomId)
  if(!loc||!card)return unavailable()
  const issuedAt=await clock(tx)
  if(issuedAt>=expires)fail(409,'CONTEXT_STALE')
  if(c.checkIn<localDay(issuedAt,loc.timezone))fail(400,'INVALID_INPUT')
  const {policy,version:roomVersion}=card.room
  const q=await tx.quote.create({data:{id:randomUUID(),ownerId,roomId,contextId,contextRevision,stayId,stayRevision,roomVersion,
    checkIn,checkOut,guests:c.guests,totalVnd:card.price.totalVnd,criteriaSnapshot:c,policySnapshot:policy,policyId:policy.id,
    policyVersion:policy.version,issuedAt,expiresAt:new Date(+issuedAt+300000),
    quoteNight:{create:card.price.nights.map(({date,baseVnd,taxVnd,feeVnd,rateVersion})=>({date:new Date(date),baseVnd,taxVnd,feeVnd,rateVersion}))}},include:nights})
  return {...envelope(quoteView(q)),sourceTime:issuedAt.toISOString()}
}

function denial(b:Row,now:Date){
  const policy=b.policySnapshot as Policy
  if(b.status!=='PENDING'&&b.status!=='CONFIRMED')return 'Yêu cầu đã kết thúc.'
  if(b.pendingExpiresAt&&b.pendingExpiresAt<=now)return 'Đã hết thời gian xử lý.'
  if(day(b.checkIn)<=localDay(now,b.roomType.hotel.location.timezone))return 'Đã qua hạn hủy theo giờ địa phương.'
  if(!(b.status==='PENDING'?policy.cancelPending:policy.cancelConfirmed))return 'Chính sách không cho phép hủy ở trạng thái này.'
  return null
}
export function bookingView(b:Row,now:Date){
  const {id,roomId,stayId,version,status,criteriaSnapshot:criteria,priceSnapshot:price,policySnapshot:policy}=b
  const cancelDeniedReason=denial(b,now)
  return {id,version,status,roomId,stayId,criteria,price,policy,createdAt:b.createdAt.toISOString(),updatedAt:b.updatedAt.toISOString(),
    pendingExpiresAt:b.pendingExpiresAt?.toISOString()??null,cancelAllowed:!cancelDeniedReason,cancelDeniedReason,watchId:b.weatherWatch?.id??null,demo:true}
}
async function publish(tx:Tx,b:Booking){
  const {ownerId,id,version,status,stayId}=b
  const first=version===1,stop=status==='CANCELLED'||status==='REJECTED'
  const watch=await tx.weatherWatch.findFirst({where:{ownerId,...(first&&stayId?{lineageId:stayId,targetType:'STAY',stayId}:{bookingId:id})}})
  if(watch){
    const updated=await tx.weatherWatch.updateMany({where:{id:watch.id,revision:watch.revision},data:{
      revision:{increment:1},targetType:'BOOKING',bookingId:id,targetRevision:version,lastEvaluatedAt:null,
      ...(stop?{optIn:false,state:'STOPPED'}:{})}})
    if(!updated.count)fail(409,'VERSION_STALE')
    const watchId=watch.id
    await tx.notification.updateMany({where:{watchId,suppressedAt:null,readAt:null,
      deliveryAttempt:{some:{state:'READY'},none:{state:{in:['SENDING','ACCEPTED','DELIVERED_TO_PROVIDER','UNKNOWN']}}}},data:{suppressedAt:b.updatedAt}})
    await tx.deliveryAttempt.updateMany({where:{notification:{watchId},state:'READY'},data:{state:'SUPPRESSED'}})
  }
  await tx.outbox.create({data:{id:randomUUID(),aggregateId:id,aggregateVersion:version,eventType:first?'booking.created':'booking.changed',payload:{id,version}}})
  await tx.$queryRaw`SELECT pg_notify('travi_booking',${JSON.stringify({id,version})})::text`
  const row=await tx.booking.findUniqueOrThrow({where:{id},include:detail})
  return envelope(bookingView(row,await clock(tx)),version)
}
export async function reserve(tx:Tx,ownerId:string,b:Order){
  const q=await tx.quote.findFirst({where:{ownerId,id:b.quoteId},include:nights})
  if(!q)return missing()
  if(!q.contextId)fail(409,'CONTEXT_STALE')
  const {roomId,stayId,checkIn,checkOut,guests,totalVnd}=q
  const {c,expires}=await lockScope(tx,ownerId,{contextId:q.contextId,contextRevision:b.contextRevision,roomId,stayId,expectedStayRevision:q.stayRevision},q.id)
  await lockStock(tx,roomId,checkIn,checkOut)
  const room=await tx.roomType.findUniqueOrThrow({where:{id:roomId},include:{policy:true,hotel:{include:{location:true}},
    rateDay:{where:{date:{gte:checkIn,lt:checkOut}},orderBy:{date:'asc'}}}})
  const now=await clock(tx)
  if(now>=q.expiresAt)fail(409,'QUOTE_EXPIRED')
  if(now>=expires||q.contextRevision!==b.contextRevision||!equal(c,q.criteriaSnapshot))fail(409,'CONTEXT_STALE')
  if(!room.active||guests>room.capacity||room.version!==q.roomVersion||room.policyId!==q.policyId||
    room.policyVersion!==q.policyVersion||q.policyVersion!==b.acceptedPolicyVersion||
    !equal({...room.policy,cancelBeforeLocalTime:room.policy.cancelBeforeLocalTime.toISOString().slice(11,16)},q.policySnapshot)||
    c.locationId!==room.hotel.locationId||c.checkIn<localDay(now,room.hotel.location.timezone))fail(409,'QUOTE_CHANGED')
  const count=(+checkOut- +checkIn)/86400000
  if(room.rateDay.length!==count||q.quoteNight.length!==count)return unavailable()
  if(room.rateDay.some((r,i)=>{
    const n=q.quoteNight[i]
    return +r.date!==+n.date||r.version!==n.rateVersion||r.baseVnd!==n.baseVnd||r.taxVnd!==n.taxVnd||r.feeVnd!==n.feeVnd
  })||q.quoteNight.reduce((sum,n)=>sum+n.baseVnd+n.taxVnd+n.feeVnd,0n)!==totalVnd)fail(409,'QUOTE_CHANGED')
  const id=randomUUID()
  const booking=await tx.booking.create({data:{id,ownerId,quoteId:q.id,roomId,stayId,checkIn,checkOut,guests,totalVnd,
    criteriaSnapshot:c,priceSnapshot:quoteView(q).price,policySnapshot:q.policySnapshot as Prisma.InputJsonValue,
    status:'PENDING',version:1,createdAt:now,updatedAt:now,pendingExpiresAt:new Date(+now+600000)}})
  const held=await tx.$executeRaw`UPDATE inventory_day SET held=held+1,version=version+1 WHERE room_id=${roomId}::uuid AND date>=${checkIn}
    AND date<${checkOut} AND held+confirmed<capacity`
  if(held!==count)return unavailable()
  await tx.bookingNight.createMany({data:q.quoteNight.map(n=>({bookingId:id,roomId,date:n.date,quantity:1,allocation:'HELD'}))})
  if(stayId)await tx.stay.update({where:{id:stayId},data:{linkedBookingId:id,updatedAt:now}})
  return publish(tx,booking)
}
export type Mode='AUTO_CONFIRM'|'AUTO_REJECT'|'MANUAL_TIMEOUT'
export async function transition(tx:Tx,id:string,expected:number,mode:Mode|'CANCEL',ownerId?:string){
  const [locked]=await tx.$queryRaw<{id:string}[]>`SELECT id FROM booking WHERE id=${id}::uuid AND (${ownerId??null}::uuid IS NULL OR owner_id=${ownerId??null}::uuid) FOR UPDATE`
  if(!locked)return missing()
  const row=await tx.booking.findUniqueOrThrow({where:{id},include:detail})
  const cancel=mode==='CANCEL'
  if(!cancel&&(row.version!==expected||row.status!=='PENDING'))return
  if(row.version!==expected)fail(409,'VERSION_STALE')
  const {roomId,checkIn,checkOut}=row
  await tx.$queryRaw`SELECT date FROM inventory_day WHERE room_id=${roomId}::uuid AND date>=${checkIn} AND date<${checkOut} ORDER BY date FOR UPDATE`
  await tx.$queryRaw`SELECT date FROM booking_night WHERE booking_id=${id}::uuid ORDER BY date FOR UPDATE`
  const now=await clock(tx)
  if(cancel&&denial(row,now))fail(409,'CANCEL_NOT_ALLOWED')
  const expired=!!row.pendingExpiresAt&&row.pendingExpiresAt<=now
  if(!cancel&&!expired&&mode==='MANUAL_TIMEOUT')return
  const confirm=!cancel&&!expired&&mode==='AUTO_CONFIRM'
  const old=row.status==='PENDING'?'HELD':'CONFIRMED'
  const changed=await tx.bookingNight.updateMany({where:{bookingId:id,roomId,date:{gte:checkIn,lt:checkOut},allocation:old,quantity:1},
    data:{allocation:confirm?'CONFIRMED':'RELEASED'}})
  const count=(+checkOut- +checkIn)/86400000
  if(changed.count!==count)fail(503,'SERVICE_UNAVAILABLE')
  const updated=await tx.inventoryDay.updateMany({where:{roomId,date:{gte:checkIn,lt:checkOut},...(old==='HELD'?{held:{gt:0}}:{confirmed:{gt:0}})},
    data:{version:{increment:1},...(old==='HELD'?{held:{decrement:1}}:{confirmed:{decrement:1}}),...(confirm?{confirmed:{increment:1}}:{})}})
  if(updated.count!==count)fail(503,'SERVICE_UNAVAILABLE')
  const next=await tx.booking.update({where:{id},data:{version:{increment:1},updatedAt:now,pendingExpiresAt:null,status:cancel?'CANCELLED':confirm?'CONFIRMED':'REJECTED'}})
  return publish(tx,next)
}

