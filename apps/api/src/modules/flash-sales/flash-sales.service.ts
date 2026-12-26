import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {readOnly} from '../../core/transaction.js'
import {money} from '../../core/money.js'
import {include,room} from '../catalog/catalog.view.js'
import {discount,live,type Rate,type Tx} from './flash-sale.rules.js'

const slotLimit=4,day=(d:Date)=>d.toISOString().slice(0,10)
export async function flashFeed(tx:Tx,ownerId:string,now=new Date()){
  const rows=await tx.flashSale.findMany({where:{active:true,submittedBy:{not:null},endsAt:{gt:now},startsAt:{lt:new Date(+now+86400000)},roomType:{active:true}},
    include:{night:{orderBy:{date:'asc'}},booking:{where:{ownerId,status:live},select:{id:true}},roomType:{include:{...include,hotel:{include:{location:true}}}}},
    orderBy:[{startsAt:'asc'},{percentOff:'desc'},{id:'asc'}],take:200})
  const slots=new Map<number,typeof rows>()
  for(const row of rows){
    const list=slots.get(+row.startsAt)
    if(list){if(list.length<10)list.push(row)}
    else if(slots.size<slotLimit)slots.set(+row.startsAt,[row])
  }
  const shown=[...slots.values()].flat()
  const prices=shown.length?await tx.$queryRaw<{id:string,base:bigint,tax:bigint,fee:bigint}[]>`
    SELECT DISTINCT ON (f.id) f.id,r.base_vnd AS base,r.tax_vnd AS tax,r.fee_vnd AS fee
    FROM flash_sale f JOIN flash_sale_night n ON n.sale_id=f.id JOIN rate_day r ON r.room_id=f.room_id AND r.date=n.date
    JOIN inventory_day i ON i.room_id=r.room_id AND i.date=r.date AND i.capacity>i.held+i.confirmed
    WHERE f.id=ANY(${shown.map(s=>s.id)}::uuid[]) AND r.date>=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
    ORDER BY f.id,r.base_vnd+r.tax_vnd+r.fee_vnd,r.date`:[]
  const rates=new Map(prices.map(p=>[p.id,{baseVnd:p.base,taxVnd:p.tax,feeVnd:p.fee}]))
  const total=(r:Rate)=>money(r.baseVnd+r.taxVnd+r.feeVnd)
  const view=(row:typeof rows[number])=>{
    const {hotel,...rest}=row.roomType,rate=rates.get(row.id)
    return rate?[{id:row.id,room:room({...rest,hotel}),hotelName:hotel.name,location:{id:hotel.location.id,label:hotel.location.label},
      percentOff:row.percentOff,originalNightlyVnd:total(rate),nightlyFromVnd:total(discount(rate,row.percentOff)),
      stayFrom:day(row.stayFrom),stayTo:day(row.stayTo),nights:row.night.map(n=>day(n.date)),quota:row.quota,remaining:row.quota-row.claimed,booked:row.booking.length>0}]:[]
  }
  return {serverTime:now.toISOString(),slots:[...slots.values()].map(list=>({startsAt:list[0].startsAt.toISOString(),
    endsAt:list[0].endsAt.toISOString(),items:list.flatMap(view)})).filter(s=>s.items.length)}
}

@Injectable()
export class FlashSalesService{
  constructor(private readonly db:PrismaClient){}
  feed(ownerId:string){return readOnly(this.db,tx=>flashFeed(tx,ownerId))}
}
