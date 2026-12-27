import type {PriceWatch,PrismaClient} from '@prisma/client'
import type {PgBoss} from 'pg-boss'
import type {Tx} from '../../core/transaction.js'
import {discount,runningSales} from '../flash-sales/flash-sale.rules.js'

const DAY=86400000,few=2
export const iso=(d:Date)=>d.toISOString().slice(0,10)
const today=(now:Date)=>new Date(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(now))
/** What the stay costs this guest now and how many rooms are left on its fullest night. Null when a night has no price. */
export async function stayPrice(tx:Tx,ownerId:string,roomId:string,checkIn:Date,checkOut:Date){
  const date={gte:checkIn,lt:checkOut},count=(+checkOut- +checkIn)/DAY
  const room=await tx.roomType.findFirst({where:{id:roomId,active:true},include:{rateDay:{where:{date}},inventoryDay:{where:{date}}}})
  if(!room||room.rateDay.length!==count||room.inventoryDay.length!==count)return null
  const sale=(await runningSales(tx,[roomId],checkIn,checkOut,ownerId)).get(roomId),onSale=new Set(sale?.night.map(n=>+n.date))
  const totalVnd=room.rateDay.map(d=>sale&&onSale.has(+d.date)?discount(d,sale.percentOff):d).reduce((n,d)=>n+d.baseVnd+d.taxVnd+d.feeVnd,0n)
  return {totalVnd,left:Math.min(...room.inventoryDay.map(d=>Math.max(0,d.capacity-d.held-d.confirmed)))}
}
/** What to tell the guest about this change, or null. The same price is not told twice in a day. */
export function change(w:Pick<PriceWatch,'lastVnd'|'lastLeft'|'noticeKind'|'noticeVnd'|'noticedAt'>,totalVnd:bigint,left:number,now:Date){
  if(!left)return w.lastLeft?'SOLD_OUT':null
  const told=w.noticeKind==='DROP'&&w.noticeVnd===totalVnd&&!!w.noticedAt&&+now- +w.noticedAt<DAY
  if(totalVnd<w.lastVnd&&!told)return 'DROP'
  return left<=few&&w.lastLeft>few?'LOW':null
}
/** Compares every watch with the real rates and stock. Running it again without a change writes nothing. */
export async function checkPrices(db:PrismaClient,now=new Date()){
  await db.priceWatch.deleteMany({where:{checkIn:{lt:today(now)}}})
  for(const w of await db.priceWatch.findMany({orderBy:{id:'asc'}})){
    const next=await stayPrice(db,w.ownerId,w.roomId,w.checkIn,w.checkOut)
    if(!next||next.totalVnd===w.lastVnd&&next.left===w.lastLeft)continue
    const kind=change(w,next.totalVnd,next.left,now)
    await db.priceWatch.updateMany({where:{id:w.id,lastVnd:w.lastVnd,lastLeft:w.lastLeft},data:{lastVnd:next.totalVnd,lastLeft:next.left,
      ...(kind?{noticeKind:kind,noticeFromVnd:w.lastVnd,noticeVnd:next.totalVnd,noticeLeft:next.left,noticedAt:now}:{})}})
  }
}
export async function startPriceJobs(db:PrismaClient,boss:PgBoss){
  const name='price.watch'
  await boss.createQueue(name,{retryLimit:2,retryDelay:30})
  await boss.work(name,async()=>checkPrices(db))
  await boss.schedule(name,'*/5 * * * *')
  await boss.send(name,{},{startAfter:5})
}
