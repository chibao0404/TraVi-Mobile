import type {Prisma} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {envelope,fail} from '../../core/http.js'
import {clock} from '../../core/transaction.js'
import {priceCombo} from '../catalog/combos.js'
import {rank} from '../catalog/ranking.js'
import {lockScope,lockStock,type Offer,type Tx,unavailable} from './booking.locks.js'
import {localDay,nights,quoteView} from './booking.view.js'

export async function issue(tx:Tx,ownerId:string,b:Offer){
  if((b.stayId===null)!==(b.expectedStayRevision===null))fail(400,'INVALID_INPUT')
  const {c,expires}=await lockScope(tx,ownerId,b)
  const {roomId,contextId,contextRevision,stayId,expectedStayRevision:stayRevision}=b
  const checkIn=new Date(c.checkIn),checkOut=new Date(c.checkOut)
  const {rooms}=b
  if(rooms&&(rooms[0].roomId!==roomId||new Set(rooms.map(r=>r.roomId)).size!==rooms.length))fail(400,'INVALID_INPUT')
  await lockStock(tx,rooms?rooms.map(r=>r.roomId):[roomId],checkIn,checkOut)
  const loc=await tx.location.findUnique({where:{id:c.locationId}})
  const combo=rooms?await priceCombo(tx,c,rooms,ownerId):null
  const card=combo?{room:combo.room,price:{totalVnd:combo.totalVnd,nights:combo.nights,flashSale:combo.flash}}:rooms?undefined:(await rank(tx,c,ownerId)).find(item=>item.room.id===roomId)
  if(!loc||!card)return unavailable()
  const issuedAt=await clock(tx)
  if(issuedAt>=expires)fail(409,'CONTEXT_STALE')
  if(c.checkIn<localDay(issuedAt,loc.timezone))fail(400,'INVALID_INPUT')
  const {policy,version:roomVersion}=card.room,flash=card.price.flashSale
  const q=await tx.quote.create({data:{id:randomUUID(),ownerId,roomId,contextId,contextRevision,stayId,stayRevision,roomVersion,
    checkIn,checkOut,guests:c.guests,totalVnd:card.price.totalVnd,criteriaSnapshot:c,policySnapshot:policy,policyId:policy.id,
    policyVersion:policy.version,issuedAt,expiresAt:new Date(+issuedAt+300000),
    ...(flash?{flashSaleId:flash.id,flashSnapshot:flash}:{}),...(combo?{roomLines:combo.lines as unknown as Prisma.InputJsonValue}:{}),
    quoteNight:{create:card.price.nights.map(({date,baseVnd,taxVnd,feeVnd,rateVersion})=>({date:new Date(date),baseVnd,taxVnd,feeVnd,rateVersion}))}},include:nights})
  return {...envelope(quoteView(q)),sourceTime:issuedAt.toISOString()}
}
