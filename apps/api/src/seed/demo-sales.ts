import type {PrismaClient} from '@prisma/client'
import {createHash} from 'node:crypto'
import {transaction} from '../core/transaction.js'
import {submitSale} from '../modules/partner/partner-sale.js'
import {places} from './demo-places.js'

const monthStart=(date:Date,ahead:number)=>new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+ahead,1))
const slotHours=[0,9,12,15,18,21,24],percents=[20,30,40,25,50]
type Hotels={id:string,rooms:{id:string}[]}[]
const uuidOf=(text:string)=>{const h=createHash('sha256').update(text).digest('hex');return [h.slice(0,8),h.slice(8,12),'5'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-')}
/** One partner account per demo hotel. Nobody can sign in with it: its Firebase id does not exist. */
async function seedPartners(db:PrismaClient,hotels:Hotels){
  const rows=hotels.map(({id}:{id:string})=>({userId:uuidOf('partner|'+id),hotelId:id}))
  await db.appUser.createMany({skipDuplicates:true,data:rows.map((r:{userId:string,hotelId:string})=>({id:r.userId,firebaseUid:'demo-partner:'+r.hotelId,kind:'REGISTERED'}))})
  await db.hotelPartner.createMany({skipDuplicates:true,data:rows})
}
/** Demo hotels post their sales the way a real hotel does, through submitSale and all of its checks:
 * six windows a day in +7, perSlot rooms each, for open nights in the next calendar month. Safe to run again. */
export async function seedFlashSales(db:PrismaClient,days=30,hotels:Hotels=places.hotels,perSlot=5){
  await seedPartners(db,hotels)
  const [{today}]=await db.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
  const rooms:{id:string,hotelId:string}[]=hotels.flatMap(h=>h.rooms.map(r=>({id:r.id,hotelId:h.id})))
  const at=(date:Date,hour:number)=>new Date(+date+(hour-7)*3600000),until=monthStart(new Date(+today+(days-1)*86400000),2)
  const open=Map.groupBy(await db.$queryRaw<{roomId:string,date:Date}[]>`SELECT r.room_id AS "roomId",r.date FROM rate_day r JOIN inventory_day i ON i.room_id=r.room_id AND i.date=r.date
    WHERE r.date>=${monthStart(today,1)} AND r.date<${until} AND i.capacity>i.held+i.confirmed AND NOT EXISTS(SELECT 1 FROM holiday h WHERE h.date=r.date) ORDER BY r.date`,x=>x.roomId)
  const posted=new Set((await db.flashSale.findMany({where:{endsAt:{gt:new Date()}},select:{roomId:true,startsAt:true}})).map(x=>x.roomId+ +x.startsAt))
  let added=0,through=today
  for(let i=0;i<days;i++)for(let slot=0;slot+1<slotHours.length;slot++)for(let k=0;k<perSlot;k++){
    // Counting from a fixed day keeps every rerun on the same rooms.
    const date=new Date(+today+i*86400000),n=(+date/86400000*6+slot)*perSlot+k,room=rooms[n*7%rooms.length],startsAt=at(date,slotHours[slot]),endsAt=at(date,slotHours[slot+1])
    through=endsAt
    if(endsAt<=new Date()||posted.has(room.id+ +startsAt))continue
    // Some nights are on sale and some are not, Friday and Saturday rarely.
    const from=monthStart(date,1),to=monthStart(date,2),nights=(open.get(room.id)??[]).filter(x=>x.date>=from&&x.date<to)
      .filter(x=>parseInt(uuidOf(room.id+ +startsAt+ +x.date).slice(0,8),16)%100<([5,6].includes(x.date.getUTCDay())?25:55)).map(x=>x.date.toISOString().slice(0,10))
    if(!nights.length)continue
    await transaction(db,tx=>submitSale(tx,uuidOf('partner|'+room.hotelId),{roomId:room.id,startsAt:startsAt.toISOString(),endsAt:endsAt.toISOString(),percentOff:percents[k%percents.length],quota:3+k%3,nights}))
    added++
  }
  return {added,through:through.toISOString()}
}
