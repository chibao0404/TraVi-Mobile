import {Body,Controller,Delete,Get,Headers,Param,Patch,Post,Query,Req,UseGuards} from '@nestjs/common'
import {PrismaClient,type Prisma} from '@prisma/client'
import {randomUUID,createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {Guard,fail,envelope,matches,schemas} from './identity.js'
import {rank,validate} from './catalog.js'

type Tx=Prisma.TransactionClient
type Request={user:{id:string,kind:string}}
type Write={contextId:string,contextRevision:number,expectedRevision?:number,resultSetId:string|null,label:string,candidateRoomIds:string[]}
const include={stayCandidate:{orderBy:{position:'asc'}},weatherWatch:{select:{id:true,targetType:true}}} as const
type Row=Prisma.StayGetPayload<{include:typeof include}>
function snapshot(row:Row){
  const {id,label,criteria,revision,candidatesNeedRefresh,linkedBookingId,updatedAt}=row
  return {id,label,criteria,revision,candidatesNeedRefresh,linkedBookingId,updatedAt:updatedAt.toISOString(),
    candidateRoomIds:row.stayCandidate.map(x=>x.roomId),watchId:row.weatherWatch?.targetType==='STAY'?row.weatherWatch.id:null}
}
function owner({user}:Request){
  if(user.kind!=='REGISTERED')fail(403,'REGISTERED_REQUIRED')
  return user.id
}
function uuid(id:string){
  if(!matches({type:'string',format:'uuid'},id))fail(400,'INVALID_INPUT')
  return id
}
function check(body:Write,update:boolean){
  const rule=update?schemas.StayUpdate:schemas.StayWrite
  if(!body||typeof body.label!=='string'||!body.label.trim()||body.label.length>80||
    !matches({...rule,properties:{...rule.properties,label:{type:'string',enum:[body.label]}}},body)||
    !body.candidateRoomIds.length||new Set(body.candidateRoomIds.map(x=>x.toLowerCase())).size!==body.candidateRoomIds.length)
    fail(400,'INVALID_INPUT')
}
async function locked(tx:Tx,ownerId:string,id:string,revision:number){
  await tx.$queryRaw`SELECT id FROM stay WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`
  const row=await tx.stay.findFirst({where:{ownerId,id,deletedAt:null},include})
  if(!row)fail(404,'NOT_FOUND')
  if(row.revision!==revision)fail(409,'VERSION_STALE')
  return row
}
async function invalidateWatch(tx:Tx,row:Row,remove:boolean){
  const revision=row.revision+1
  const watchId=snapshot(row).watchId
  if(watchId){
    await tx.weatherWatch.updateMany({where:{id:watchId,targetType:'STAY',stayId:row.id,ownerId:row.ownerId},
      data:{revision:{increment:1},targetRevision:revision,...(remove?{state:'STOPPED',optIn:false}:{lastEvaluatedAt:null})}})
    await tx.notification.updateMany({where:{watchId,suppressedAt:null,readAt:null,
      deliveryAttempt:{some:{state:'READY'},none:{state:{in:['SENDING','ACCEPTED','DELIVERED_TO_PROVIDER','UNKNOWN']}}}},data:{suppressedAt:new Date()}})
    await tx.deliveryAttempt.updateMany({where:{notification:{watchId},state:'READY'},data:{state:'SUPPRESSED'}})
  }
  await tx.outbox.create({data:{id:randomUUID(),aggregateId:row.id,aggregateVersion:revision,
    eventType:remove?'STAY_DELETED':'STAY_UPDATED',payload:{stayId:row.id,revision}}})
}
async function write(tx:Tx,ownerId:string,b:Write,id?:string){
  const {contextId,contextRevision,resultSetId,candidateRoomIds:ids}=b
  const [ctx]=await tx.$queryRaw<{criteria:unknown,revision:number}[]>`SELECT criteria, revision FROM search_context
    WHERE id=${contextId}::uuid AND owner_id=${ownerId}::uuid AND expires_at>now() FOR UPDATE`
  if(!ctx)fail(404,'NOT_FOUND')
  if(ctx.revision!==contextRevision)fail(409,'CONTEXT_STALE')
  const criteria=ctx.criteria
  validate(criteria)
  const old=id?await locked(tx,ownerId,id,b.expectedRevision!):null
  const changed=old&&!equal(old.criteria,criteria)
  let refresh=false
  if(resultSetId){
    const set=await tx.resultSet.findFirst({where:{id:resultSetId,contextId,contextRevision,ownerId,expiresAt:{gt:new Date()}}})
    if(!set||!equal(set.criteria,criteria))fail(409,'RESULT_SET_EXPIRED')
    const rooms=await rank(tx,criteria)
    if(ids.some(x=>!Array.isArray(set.roomIds)||!set.roomIds.includes(x)||!rooms.some(r=>r.room.id===x)))fail(422,'INVALID_INPUT')
  }else{
    if(!old)fail(400,'INVALID_INPUT')
    const previous=snapshot(old).candidateRoomIds
    if(!equal(ids,previous)){
      // Only a strict ordered subset. Keep checkedAt at database precision.
      if(changed||old.label!==b.label||!ids.length||ids.length>=previous.length||
        !equal(previous.filter(room=>ids.includes(room)),ids))fail(400,'INVALID_INPUT')
      await tx.stayCandidate.deleteMany({where:{stayId:old.id,roomId:{notIn:ids}}})
      // Move left in ascending order to avoid transient position collisions.
      for(const [i,roomId] of ids.entries()){
        await tx.stayCandidate.update({where:{stayId_roomId:{stayId:old.id,roomId}},data:{position:i+1}})
      }
      const updated=await tx.stay.update({where:{id:old.id},data:{revision:{increment:1},updatedAt:new Date()},include})
      await invalidateWatch(tx,old,false)
      return envelope(snapshot(updated),updated.revision)
    }
    const {checkIn,checkOut,budgetTotalVnd,...fixed}=criteria
    if(!equal({...old.criteria as object,checkIn,checkOut,budgetTotalVnd},{...fixed,checkIn,checkOut,budgetTotalVnd}))fail(400,'INVALID_INPUT')
    refresh=!!changed||old.candidatesNeedRefresh
  }
  const label=b.label.trim()
  if(old&&!changed&&old.label===label&&old.candidatesNeedRefresh===refresh&&equal(ids,snapshot(old).candidateRoomIds))
    return envelope(snapshot(old),old.revision)
  const fields={criteria,label,candidatesNeedRefresh:refresh,updatedAt:new Date()}
  const create=ids.map((roomId,i)=>({roomId,position:i+1,checkedAt:refresh?null:new Date()}))
  const row=old?await tx.stay.update({where:{id:old.id},data:{...fields,revision:{increment:1},
    stayCandidate:{deleteMany:{},create}},include}):
    await tx.stay.create({data:{...fields,id:randomUUID(),ownerId,stayCandidate:{create}},include})
  if(old)await invalidateWatch(tx,old,false)
  return envelope(snapshot(row),row.revision)
}
@Controller('api/v1/stays')
@UseGuards(Guard)
export class Stays {
  constructor(private readonly db:PrismaClient){}
  private keyed(ownerId:string,operation:string,key:string,input:unknown,run:(tx:Tx)=>Promise<ReturnType<typeof envelope>>){
    if(!/^[A-Za-z0-9_-]{16,100}$/.test(key))fail(400,'INVALID_INPUT')
    const requestHash=createHash('sha256').update(JSON.stringify(input,Object.keys(input as object).sort())).digest('hex')
    return this.db.$transaction(async tx=>{
      const scope={ownerId,operation,key}
      await tx.requestKey.createMany({data:[{...scope,requestHash,state:'PROCESSING'}],skipDuplicates:true})
      const where={ownerId_operation_key:scope}
      const record=await tx.requestKey.findUniqueOrThrow({where})
      if(record.requestHash!==requestHash)fail(409,'IDEMPOTENCY_CONFLICT')
      if(record.responseJson){
        if(operation==='createStay'&&record.resourceId&&!await tx.stay.count({where:{ownerId,id:record.resourceId,deletedAt:null}}))fail(404,'NOT_FOUND')
        return record.responseJson
      }
      const result=await run(tx)
      await tx.requestKey.update({where,data:{state:'SUCCEEDED',resourceId:(result.data as {id?:string}).id,responseJson:result as Prisma.InputJsonValue}})
      return result
    })
  }
  @Get()
  async list(@Req() req:Request,@Query() q:{limit?:string,cursor?:string}){
    const ownerId=owner(req),limit=Number(q.limit??20)
    if(!Number.isInteger(limit)||limit<1||limit>50)fail(400,'INVALID_INPUT')
    const where={ownerId,deletedAt:null}
    if(q.cursor&&!await this.db.stay.count({where:{...where,id:uuid(q.cursor)}}))fail(400,'INVALID_INPUT')
    const rows=await this.db.stay.findMany({where,include,orderBy:[{updatedAt:'desc'},{id:'asc'}],
      ...(q.cursor?{cursor:{id:q.cursor},skip:1}:{}),take:limit+1})
    return envelope({items:rows.slice(0,limit).map(snapshot),nextCursor:rows.length>limit?rows[limit-1].id:null})
  }
  @Get(':id')
  async get(@Req() req:Request,@Param('id') id:string){
    const row=await this.db.stay.findFirst({where:{ownerId:owner(req),id:uuid(id),deletedAt:null},include})
    if(!row)fail(404,'NOT_FOUND')
    return envelope(snapshot(row),row.revision)
  }
  @Post()
  create(@Req() req:Request,@Body() b:Write,@Headers('idempotency-key') key:string){
    const uid=owner(req)
    check(b,false)
    return this.keyed(uid,'createStay',key,b,tx=>write(tx,uid,b))
  }
  @Patch(':id')
  update(@Req() req:Request,@Param('id') id:string,@Body() b:Write){
    const uid=owner(req)
    check(b,true)
    return this.db.$transaction(tx=>write(tx,uid,b,uuid(id)))
  }
  @Delete(':id')
  remove(@Req() req:Request,@Param('id') id:string,@Body() b:{expectedRevision:number},@Headers('idempotency-key') key:string){
    const uid=owner(req)
    if(!matches(schemas.DeleteStayRequest,b))fail(400,'INVALID_INPUT')
    return this.keyed(uid,'deleteStay',key,{id:uuid(id),...b},async tx=>{
      const row=await locked(tx,uid,id,b.expectedRevision)
      if(row.linkedBookingId||await tx.booking.count({where:{stayId:id}}))fail(409,'STAY_HAS_BOOKING')
      await tx.stay.update({where:{id},data:{deletedAt:new Date(),revision:{increment:1},updatedAt:new Date()}})
      await invalidateWatch(tx,row,true)
      return envelope({ok:true})
    })
  }
}
