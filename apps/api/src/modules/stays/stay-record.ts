import type {Prisma} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {envelope,fail} from '../../core/http.js'
import {validate} from '../catalog/criteria.js'
import {rank} from '../catalog/ranking.js'

export type Tx=Prisma.TransactionClient
export type Write={contextId:string,contextRevision:number,expectedRevision?:number,resultSetId:string|null,label:string,candidateRoomIds:string[]}
export const include={stayCandidate:{orderBy:{position:'asc'}},weatherWatch:{select:{id:true,targetType:true}}} as const
type Row=Prisma.StayGetPayload<{include:typeof include}>
export function snapshot(row:Row){
  const {id,label,criteria,revision,candidatesNeedRefresh,linkedBookingId,updatedAt}=row
  return {id,label,criteria,revision,candidatesNeedRefresh,linkedBookingId,updatedAt:updatedAt.toISOString(),
    candidateRoomIds:row.stayCandidate.map(x=>x.roomId),watchId:row.weatherWatch?.targetType==='STAY'?row.weatherWatch.id:null}
}
export async function locked(tx:Tx,ownerId:string,id:string,revision:number){
  await tx.$queryRaw`SELECT id FROM stay WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`
  const row=await tx.stay.findFirst({where:{ownerId,id,deletedAt:null},include})
  if(!row)fail(404,'NOT_FOUND')
  if(row.revision!==revision)fail(409,'VERSION_STALE')
  return row
}
export async function invalidateWatch(tx:Tx,row:Row,remove:boolean){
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
export async function write(tx:Tx,ownerId:string,b:Write,id?:string){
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
    const rooms=await rank(tx,criteria,ownerId)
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
