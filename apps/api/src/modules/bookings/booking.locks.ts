import type {Prisma} from '@prisma/client'
import {isDeepStrictEqual as equal} from 'node:util'
import {fail} from '../../core/http.js'
import type {Pick} from '../catalog/combos.js'
import {validate} from '../catalog/criteria.js'

export type Tx=Prisma.TransactionClient
export type Offer={contextId:string,contextRevision:number,roomId:string,stayId:string|null,expectedStayRevision:number|null,rooms?:Pick[]}
export const missing=():never=>fail(404,'NOT_FOUND')
export const unavailable=():never=>fail(409,'AVAILABILITY_CHANGED')
export async function lockScope(tx:Tx,ownerId:string,b:Offer,usedId?:string){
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
export async function lockStock(tx:Tx,ids:string[],start:Date,end:Date){
  // Always the same order, so two groups cannot wait for each other.
  for(const roomId of [...ids].sort())await lockRoom(tx,roomId,start,end)
}
async function lockRoom(tx:Tx,roomId:string,start:Date,end:Date){
  await tx.$queryRaw`SELECT id FROM room_type WHERE id=${roomId}::uuid FOR UPDATE`
  await tx.$queryRaw`SELECT date FROM rate_day WHERE room_id=${roomId}::uuid AND date>=${start} AND date<${end} ORDER BY date FOR UPDATE`
  await tx.$queryRaw`SELECT date FROM inventory_day WHERE room_id=${roomId}::uuid AND date>=${start} AND date<${end} ORDER BY date FOR UPDATE`
}
