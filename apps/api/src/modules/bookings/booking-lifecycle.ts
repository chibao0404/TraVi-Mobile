import type {Booking,Prisma} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {envelope,fail} from '../../core/http.js'
import {clock} from '../../core/transaction.js'
import {bookedAd} from '../ads/ads.service.js'
import {type Line,nightsOf,salePlaces} from '../catalog/combos.js'
import {claimSale,discount,type FlashPrice,releaseSale} from '../flash-sales/flash-sale.rules.js'
import {lockScope,lockStock,missing,type Tx,unavailable} from './booking.locks.js'
import {bookingView,day,denial,detail,localDay,nights,type Order,quoteView,type Snapshot} from './booking.view.js'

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
/** Every room of the combo still exists, with the same facts and the same nightly price as the quote. */
async function sameLines(tx:Tx,lines:Line[],first:{hotelId:string,policyId:string,policyVersion:number},q:Snapshot,onSale:ReadonlySet<string>){
  const rooms=await tx.roomType.findMany({where:{id:{in:lines.map(l=>l.roomId)}},include:{rateDay:{where:{date:{gte:q.checkIn,lt:q.checkOut}},orderBy:{date:'asc'}}}})
  const same=lines.every(l=>{
    const r=rooms.find(x=>x.id===l.roomId)
    return !!r&&r.active&&r.version===l.version&&r.capacity===l.capacity&&r.hotelId===first.hotelId&&r.policyId===first.policyId&&r.policyVersion===first.policyVersion&&
      r.rateDay.length===l.nights.length&&r.rateDay.every((rate,i)=>{const n=l.nights[i],d=l.percentOff&&onSale.has(day(rate.date))?discount(rate,l.percentOff):rate
        return day(d.date)===n.date&&d.version===n.rateVersion&&d.baseVnd===BigInt(n.baseVnd)&&d.taxVnd===BigInt(n.taxVnd)&&d.feeVnd===BigInt(n.feeVnd)})
  })
  return same&&nightsOf(lines).every((n,i)=>BigInt(n.totalVnd)===q.quoteNight[i].baseVnd+q.quoteNight[i].taxVnd+q.quoteNight[i].feeVnd)
}
export async function reserve(tx:Tx,ownerId:string,b:Order){
  const q=await tx.quote.findFirst({where:{ownerId,id:b.quoteId},include:nights})
  if(!q)return missing()
  if(!q.contextId)fail(409,'CONTEXT_STALE')
  const {roomId,stayId,checkIn,checkOut,guests,totalVnd}=q
  const {c,expires}=await lockScope(tx,ownerId,{contextId:q.contextId,contextRevision:b.contextRevision,roomId,stayId,expectedStayRevision:q.stayRevision},q.id)
  const lines=q.roomLines as Line[]|null
  await lockStock(tx,lines?lines.map(l=>l.roomId):[roomId],checkIn,checkOut)
  const room=await tx.roomType.findUniqueOrThrow({where:{id:roomId},include:{policy:true,hotel:{include:{location:true}},
    rateDay:{where:{date:{gte:checkIn,lt:checkOut}},orderBy:{date:'asc'}}}})
  const now=await clock(tx)
  if(now>=q.expiresAt)fail(409,'QUOTE_EXPIRED')
  if(now>=expires||q.contextRevision!==b.contextRevision||!equal(c,q.criteriaSnapshot))fail(409,'CONTEXT_STALE')
  if(!room.active||!lines&&guests>room.capacity||room.version!==q.roomVersion||room.policyId!==q.policyId||
    room.policyVersion!==q.policyVersion||q.policyVersion!==b.acceptedPolicyVersion||
    !equal({...room.policy,cancelBeforeLocalTime:room.policy.cancelBeforeLocalTime.toISOString().slice(11,16)},q.policySnapshot)||
    c.locationId!==room.hotel.locationId||c.checkIn<localDay(now,room.hotel.location.timezone))fail(409,'QUOTE_CHANGED')
  const count=(+checkOut- +checkIn)/86400000
  if(room.rateDay.length!==count||q.quoteNight.length!==count)return unavailable()
  // A quoted sale price stays valid for the quote's 5 minutes, even when the sale window has just closed.
  const flash=q.flashSnapshot as FlashPrice|null
  const onSale=new Set(flash?.nights.map(n=>n.date))
  if(lines?!await sameLines(tx,lines,room,q,onSale):room.rateDay.some((rate,i)=>{
    const n=q.quoteNight[i],r=flash&&onSale.has(day(rate.date))?discount(rate,flash.percentOff):rate
    return +r.date!==+n.date||r.version!==n.rateVersion||r.baseVnd!==n.baseVnd||r.taxVnd!==n.taxVnd||r.feeVnd!==n.feeVnd
  })||q.quoteNight.reduce((sum,n)=>sum+n.baseVnd+n.taxVnd+n.feeVnd,0n)!==totalVnd)fail(409,'QUOTE_CHANGED')
  if(flash&&!await claimSale(tx,ownerId,flash.id,flash.percentOff,salePlaces(lines)))fail(409,'QUOTE_CHANGED')
  const id=randomUUID()
  const booking=await tx.booking.create({data:{id,ownerId,quoteId:q.id,roomId,stayId,checkIn,checkOut,guests,totalVnd,flashSaleId:q.flashSaleId,...(lines?{roomLines:lines as unknown as Prisma.InputJsonValue}:{}),
    criteriaSnapshot:c,priceSnapshot:quoteView(q).price,policySnapshot:q.policySnapshot as Prisma.InputJsonValue,
    status:'PENDING',version:1,createdAt:now,updatedAt:now,pendingExpiresAt:new Date(+now+600000)}})
  // All rooms or none: a missing one rolls the whole order back.
  for(const {roomId:heldId,quantity} of lines??[{roomId,quantity:1}]){
    const held=await tx.$executeRaw`UPDATE inventory_day SET held=held+${quantity}::int,version=version+1 WHERE room_id=${heldId}::uuid AND date>=${checkIn}
      AND date<${checkOut} AND held+confirmed+${quantity}::int<=capacity`
    if(held!==count)return unavailable()
    await tx.bookingNight.createMany({data:q.quoteNight.map(n=>({bookingId:id,roomId:heldId,date:n.date,quantity,allocation:'HELD'}))})
  }
  if(stayId)await tx.stay.update({where:{id:stayId},data:{linkedBookingId:id,updatedAt:now}})
  await bookedAd(tx,ownerId,room.hotelId)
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
  const lines=(row.roomLines as Line[]|null)?.map(({roomId,quantity})=>({roomId,quantity}))??[{roomId,quantity:1}]
  for(const {roomId} of [...lines].sort((a,b)=>a.roomId<b.roomId?-1:1))
    await tx.$queryRaw`SELECT date FROM inventory_day WHERE room_id=${roomId}::uuid AND date>=${checkIn} AND date<${checkOut} ORDER BY date FOR UPDATE`
  await tx.$queryRaw`SELECT date FROM booking_night WHERE booking_id=${id}::uuid ORDER BY date FOR UPDATE`
  const now=await clock(tx)
  if(cancel&&denial(row,now))fail(409,'CANCEL_NOT_ALLOWED')
  const expired=!!row.pendingExpiresAt&&row.pendingExpiresAt<=now
  if(!cancel&&!expired&&mode==='MANUAL_TIMEOUT')return
  const confirm=!cancel&&!expired&&mode==='AUTO_CONFIRM'
  const old=row.status==='PENDING'?'HELD':'CONFIRMED'
  const count=(+checkOut- +checkIn)/86400000
  for(const {roomId,quantity} of lines){
    const changed=await tx.bookingNight.updateMany({where:{bookingId:id,roomId,date:{gte:checkIn,lt:checkOut},allocation:old,quantity},
      data:{allocation:confirm?'CONFIRMED':'RELEASED'}})
    if(changed.count!==count)fail(503,'SERVICE_UNAVAILABLE')
    const updated=await tx.inventoryDay.updateMany({where:{roomId,date:{gte:checkIn,lt:checkOut},...(old==='HELD'?{held:{gte:quantity}}:{confirmed:{gte:quantity}})},
      data:{version:{increment:1},...(old==='HELD'?{held:{decrement:quantity}}:{confirmed:{decrement:quantity}}),...(confirm?{confirmed:{increment:quantity}}:{})}})
    if(updated.count!==count)fail(503,'SERVICE_UNAVAILABLE')
  }
  if(row.flashSaleId&&!confirm)await releaseSale(tx,row.flashSaleId,salePlaces(row.roomLines))
  const next=await tx.booking.update({where:{id},data:{version:{increment:1},updatedAt:now,pendingExpiresAt:null,status:cancel?'CANCELLED':confirm?'CONFIRMED':'REJECTED'}})
  return publish(tx,next)
}
