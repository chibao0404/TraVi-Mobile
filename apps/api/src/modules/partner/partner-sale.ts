import type {Prisma} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {fail} from '../../core/http.js'
import {clock} from '../../core/transaction.js'

type Tx=Prisma.TransactionClient
export type SaleInput={roomId:string,startsAt:string,endsAt:string,percentOff:number,quota:number,nights:string[]}
const hour=3600000,longest=24*hour,ahead=60*24*hour
const iso=(d:Date)=>d.toISOString().slice(0,10)
export const parts={night:{orderBy:{date:'asc'}},roomType:{select:{name:true,hotel:{select:{id:true,name:true}}}}} as const
export function view(row:Prisma.FlashSaleGetPayload<{include:typeof parts}>,now:Date){
  const status=!row.active?'WITHDRAWN':row.endsAt<=now?'ENDED':row.startsAt<=now?'RUNNING':'UPCOMING'
  return {id:row.id,status,roomId:row.roomId,roomName:row.roomType.name,hotelId:row.roomType.hotel.id,hotelName:row.roomType.hotel.name,startsAt:row.startsAt.toISOString(),
    endsAt:row.endsAt.toISOString(),percentOff:row.percentOff,quota:row.quota,claimed:row.claimed,nights:row.night.map(n=>iso(n.date)),createdAt:row.createdAt.toISOString()}
}
/** A hotel posts one sale for one of its own rooms. The only way a sale gets into the app. */
export async function submitSale(tx:Tx,userId:string,b:SaleInput){
  const now=await clock(tx),startsAt=new Date(b.startsAt),endsAt=new Date(b.endsAt),nights=[...b.nights].sort()
  if(![startsAt,endsAt].every(d=>Number.isFinite(+d))||endsAt<=now||endsAt<=startsAt||+endsAt- +startsAt>longest||+startsAt- +now>ahead||
    !nights.length||new Set(nights).size!==nights.length)fail(400,'INVALID_INPUT')
  // Another hotel's room looks the same as a room that does not exist.
  const [room]=await tx.$queryRaw<{id:string}[]>`SELECT r.id FROM room_type r JOIN hotel_partner p ON p.hotel_id=r.hotel_id AND p.user_id=${userId}::uuid
    WHERE r.id=${b.roomId}::uuid AND r.active FOR UPDATE OF r`
  if(!room)fail(404,'NOT_FOUND')
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(now)
  if(nights[0]<=today)fail(400,'INVALID_INPUT')
  // One sale at a time per room, so a guest never sees two prices for it.
  if(await tx.flashSale.count({where:{roomId:b.roomId,OR:[{startsAt},{active:true,startsAt:{lt:endsAt},endsAt:{gt:startsAt}}]}}))fail(409,'SALE_OVERLAP')
  const [{open}]=await tx.$queryRaw<{open:number}[]>`SELECT count(*)::int AS open FROM rate_day r JOIN inventory_day i ON i.room_id=r.room_id AND i.date=r.date
    WHERE r.room_id=${b.roomId}::uuid AND r.date=ANY(${nights}::date[]) AND i.capacity>i.held+i.confirmed`
  if(open!==nights.length)fail(409,'AVAILABILITY_CHANGED')
  const row=await tx.flashSale.create({data:{id:randomUUID(),roomId:b.roomId,startsAt,endsAt,percentOff:b.percentOff,quota:b.quota,submittedBy:userId,createdAt:now,
    stayFrom:new Date(nights[0]),stayTo:new Date(Date.parse(nights.at(-1)!)+24*hour),night:{create:nights.map(date=>({date:new Date(date)}))}},include:parts})
  return view(row,now)
}
/** Stops new bookings at the sale price at once. Bookings already made keep their price. */
export async function withdrawSale(tx:Tx,userId:string,id:string){
  const [own]=await tx.$queryRaw<{id:string}[]>`SELECT f.id FROM flash_sale f JOIN room_type r ON r.id=f.room_id JOIN hotel_partner p ON p.hotel_id=r.hotel_id AND p.user_id=${userId}::uuid
    WHERE f.id=${id}::uuid FOR UPDATE OF f`
  if(!own)fail(404,'NOT_FOUND')
  const now=await clock(tx)
  await tx.flashSale.updateMany({where:{id,active:true},data:{active:false,withdrawnAt:now}})
  return view(await tx.flashSale.findUniqueOrThrow({where:{id},include:parts}),now)
}
