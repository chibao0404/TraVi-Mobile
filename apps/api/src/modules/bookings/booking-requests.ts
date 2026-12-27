import type {BookingRequest} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {fail,missing} from '../../core/http.js'
import {clock,type Tx} from '../../core/transaction.js'
import {day,localDay} from './booking.view.js'

export const requestKinds=['EARLY_CHECK_IN','LATE_CHECK_OUT','EXTRA_BED','DATE_CHANGE','SUPPORT'] as const
export type RequestKind=typeof requestKinds[number]
export type RequestInput={kind:RequestKind,message:string,turnId:string|null}
/** Kept with the assistant's answer until the guest sends it. */
export type RequestDraft={bookingId:string,kind:RequestKind,message:string,context:string[]}
const most=20
export const requestView=(r:BookingRequest)=>({id:r.id,bookingId:r.bookingId,kind:r.kind,message:r.message,context:r.context,status:r.status,reply:r.reply,
  createdAt:r.createdAt.toISOString(),answeredAt:r.answeredAt?.toISOString()??null})
/** Why this booking can no longer take a request, or null. */
export function closedFor(kind:RequestKind,b:{status:string,checkIn:Date,checkOut:Date},today:string){
  if(b.status!=='PENDING'&&b.status!=='CONFIRMED')return 'Đơn này đã kết thúc nên không gửi thêm yêu cầu được.'
  if(day(b.checkOut)<today)return 'Kỳ ở này đã qua.'
  if((kind==='EARLY_CHECK_IN'||kind==='DATE_CHANGE')&&day(b.checkIn)<today)return 'Bạn đã qua ngày nhận phòng nên yêu cầu này không còn áp dụng.'
  return null
}
export async function requestsOf(tx:Tx,ownerId:string,bookingId:string){
  if(!await tx.booking.count({where:{id:bookingId,ownerId}}))return missing()
  return {items:(await tx.bookingRequest.findMany({where:{bookingId,ownerId},orderBy:[{createdAt:'desc'},{id:'asc'}],take:most})).map(requestView)}
}
/** Sends one request to the hotel. A second open request of the same kind returns the first one. */
export async function sendRequest(tx:Tx,ownerId:string,bookingId:string,{kind,message,turnId}:RequestInput){
  await tx.$queryRaw`SELECT id FROM booking WHERE id=${bookingId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`
  const booking=await tx.booking.findFirst({where:{id:bookingId,ownerId},include:{roomType:{select:{hotel:{select:{location:{select:{timezone:true}}}}}}}})
  if(!booking)return missing()
  const open=await tx.bookingRequest.findFirst({where:{bookingId,kind,status:'OPEN'}})
  if(open)return requestView(open)
  const now=await clock(tx),text=message.trim().normalize('NFC')
  if(!text)fail(400,'INVALID_INPUT')
  if(closedFor(kind,booking,localDay(now,booking.roomType.hotel.location.timezone)))fail(409,'BOOKING_CLOSED')
  if(await tx.bookingRequest.count({where:{bookingId}})>=most)fail(429,'RATE_LIMITED')
  // Only the lines the guest saw in the assistant's draft go along.
  const turn=turnId?await tx.conversationTurn.findFirst({where:{id:turnId,ownerId,state:'COMPLETED',expiresAt:{gt:now}},select:{validatedResponse:true}}):null
  const draft=(turn?.validatedResponse as {request?:RequestDraft}|null)?.request
  if(turnId&&draft?.bookingId!==bookingId)fail(409,'CONTEXT_STALE')
  return requestView(await tx.bookingRequest.create({data:{id:randomUUID(),ownerId,bookingId,kind,message:text,context:draft?.context??[],createdAt:now}}))
}
const parts={booking:{select:{status:true,checkIn:true,checkOut:true,guests:true,roomType:{select:{name:true,hotel:{select:{name:true}}}}}}} as const
/** Requests about the bookings of these hotels, the ones still waiting first. The guest's account stays private. */
export async function hotelRequests(tx:Tx,hotelIds:string[]){
  const rows=await tx.bookingRequest.findMany({where:{booking:{roomType:{hotelId:{in:hotelIds}}}},include:parts,orderBy:[{answeredAt:{sort:'desc',nulls:'first'}},{createdAt:'asc'},{id:'asc'}],take:100})
  return {items:rows.map(({booking:b,...r})=>({...requestView(r),hotelName:b.roomType.hotel.name,roomName:b.roomType.name,checkIn:day(b.checkIn),checkOut:day(b.checkOut),guests:b.guests,bookingStatus:b.status}))}
}
/** The hotel answers once. The booking keeps its dates and price. */
export async function answerRequest(tx:Tx,userId:string,hotelIds:string[],id:string,{accepted,reply}:{accepted:boolean,reply:string}){
  const text=reply.trim().normalize('NFC')
  if(!text)fail(400,'INVALID_INPUT')
  if(!await tx.bookingRequest.count({where:{id,booking:{roomType:{hotelId:{in:hotelIds}}}}}))return missing()
  const {count}=await tx.bookingRequest.updateMany({where:{id,status:'OPEN'},data:{status:accepted?'ACCEPTED':'DECLINED',reply:text,answeredBy:userId,answeredAt:await clock(tx)}})
  if(!count)fail(409,'VERSION_STALE')
  return requestView(await tx.bookingRequest.findUniqueOrThrow({where:{id}}))
}
