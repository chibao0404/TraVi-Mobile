import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {readOnly} from '../../core/transaction.js'
import type {Prisma} from '@prisma/client'
import {fail} from '../../core/http.js'
import {money} from '../../core/money.js'
import {discount,runningSales} from '../flash-sales/flash-sale.rules.js'

type Tx=Prisma.TransactionClient
/** Writes rate_day from room_pricing and holiday. A holiday replaces the weekday change when it is higher.
 * Changed nights get a new version, so an open quote with the old price is refused at booking. */
export const applyPrices=(tx:Tx,nights:number)=>tx.$executeRaw`
  INSERT INTO rate_day(room_id,date,base_vnd,tax_vnd,fee_vnd,version)
  SELECT p.room_id,d.date,round(p.base_vnd*(100+greatest(p.weekday_percent[extract(dow FROM d.date)::int+1],h.surcharge_percent))/100.0,-4)::bigint,0,0,1
  FROM room_pricing p CROSS JOIN (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+n AS date FROM generate_series(0,${nights}::int-1) n) d
    LEFT JOIN holiday h ON h.date=d.date
  ON CONFLICT(room_id,date) DO UPDATE SET base_vnd=excluded.base_vnd,version=rate_day.version+1 WHERE rate_day.base_vnd<>excluded.base_vnd`

const iso=(d:Date)=>d.toISOString().slice(0,10)
export async function priceCalendar(tx:Tx,roomId:string,month:string,ownerId:string){
  const first=new Date(month+'-01'),next=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,1)),date={gte:first,lt:next}
  const row=await tx.roomType.findFirst({where:{id:roomId,active:true},include:{hotel:{select:{location:{select:{timezone:true}}}},
    rateDay:{where:{date},orderBy:{date:'asc'}},inventoryDay:{where:{date}}}})
  if(!row)return fail(404,'NOT_FOUND')
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:row.hotel.location.timezone}).format(Date.now())
  const holidays=new Map((await tx.holiday.findMany({where:{date}})).map(h=>[iso(h.date),h.name]))
  const free=new Set(row.inventoryDay.filter(d=>d.capacity>d.held+d.confirmed).map(d=>iso(d.date)))
  const sale=(await runningSales(tx,[roomId],first,next,ownerId)).get(roomId)
  const nights=new Set(sale?.night.map(n=>iso(n.date)))
  const total=(r:{baseVnd:bigint,taxVnd:bigint,feeVnd:bigint})=>money(r.baseVnd+r.taxVnd+r.feeVnd)
  return {roomId,month,percentOff:sale?.percentOff??null,days:row.rateDay.filter(r=>iso(r.date)>=today).map(r=>{
    const at=iso(r.date),flash=!!sale&&nights.has(at),holiday=holidays.get(at)??null
    return {date:at,available:free.has(at),originalVnd:total(r),totalVnd:total(flash?discount(r,sale.percentOff):r),flash,holiday,
      kind:holiday?'HOLIDAY':[0,5,6].includes(r.date.getUTCDay())?'WEEKEND':'WEEKDAY'}
  })}
}

@Injectable()
export class PricingService{
  constructor(private readonly db:PrismaClient){}
  calendar(roomId:string,month:string,ownerId:string){return readOnly(this.db,tx=>priceCalendar(tx,roomId,month,ownerId))}
}
