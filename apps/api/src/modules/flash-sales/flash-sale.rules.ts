import type {FlashSale,Prisma} from '@prisma/client'
import {fail} from '../../core/http.js'

export type Tx=Prisma.TransactionClient
export type Rate={baseVnd:bigint,taxVnd:bigint,feeVnd:bigint}
export type FlashPrice={id:string,percentOff:number,endsAt:string,originalTotalVnd:number,nights:{date:string,originalTotalVnd:number}[]}
export const live={in:['PENDING','CONFIRMED']}
/** Every part is reduced and rounded down to a whole đồng, so the nights always add up to the total. */
export function discount<T extends Rate>(rate:T,percentOff:number):T{
  const cut=(n:bigint)=>n*BigInt(100-percentOff)/100n
  return {...rate,baseVnd:cut(rate.baseVnd),taxVnd:cut(rate.taxVnd),feeVnd:cut(rate.feeVnd)}
}
/** Best running sale per room that covers at least one night of the stay. Only its own nights are reduced.
 * One live booking per account and sale. */
export async function runningSales(tx:Tx,roomIds:string[],checkIn:Date,checkOut:Date,ownerId?:string|null){
  const now=new Date(),date={gte:checkIn,lt:checkOut}
  const rows=await tx.flashSale.findMany({where:{roomId:{in:roomIds},active:true,submittedBy:{not:null},startsAt:{lte:now},endsAt:{gt:now},
    night:{some:{date}},claimed:{lt:tx.flashSale.fields.quota},
    ...(ownerId?{booking:{none:{ownerId,status:live}}}:{})},include:{night:{where:{date}}},orderBy:[{percentOff:'asc'},{id:'asc'}]})
  return new Map(rows.map(s=>[s.roomId,s]))
}
/** Takes one place per reduced room. The caller already holds the room and stock locks. */
export async function claimSale(tx:Tx,ownerId:string,id:string,percentOff:number,places=1){
  const [sale]=await tx.$queryRaw<{percent_off:number}[]>`SELECT percent_off FROM flash_sale WHERE id=${id}::uuid AND active FOR UPDATE`
  if(sale?.percent_off!==percentOff)return false
  if(await tx.booking.count({where:{ownerId,flashSaleId:id,status:live}}))return false
  return await tx.$executeRaw`UPDATE flash_sale SET claimed=claimed+${places}::int WHERE id=${id}::uuid AND claimed+${places}::int<=quota`===1
}
export async function releaseSale(tx:Tx,id:string,places=1){
  if(await tx.$executeRaw`UPDATE flash_sale SET claimed=claimed-${places}::int WHERE id=${id}::uuid AND claimed>=${places}::int`!==1)fail(503,'SERVICE_UNAVAILABLE')
}
export const flashView=(sale:FlashSale,originalTotalVnd:number,nights:FlashPrice['nights']):FlashPrice=>
  ({id:sale.id,percentOff:sale.percentOff,endsAt:sale.endsAt.toISOString(),originalTotalVnd,nights})
