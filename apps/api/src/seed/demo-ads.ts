import type {PrismaClient} from '@prisma/client'
import {createHash} from 'node:crypto'
import {listed} from '../modules/assistant/chat/facilities.js'

const uuid=(text:string)=>{const h=createHash('sha256').update(text).digest('hex');return [h.slice(0,8),h.slice(8,12),'5'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-')}
const wishes=['pool','gym','spa','beach','parking'] as const
/** Sample campaigns, no hotel paid for them. Half the hotels of each city, spread over its prices, then enough more that
 * a wish such as a pool still finds two. A city with one hotel has nothing to put first. Safe to run again. */
export async function seedCampaigns(db:PrismaClient,days=180){
  const [{today}]=await db.$queryRaw<{today:Date}[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today`
  const hotels=await db.$queryRaw<{id:string,city:string,facilities:string[]}[]>`SELECT h.id,h.location_id AS city,h.facilities FROM hotel h
    JOIN room_type r ON r.hotel_id=h.id AND r.active JOIN rate_day d ON d.room_id=r.id AND d.date>${today}
    GROUP BY h.id ORDER BY min(d.base_vnd),h.id`
  const chosen=[...Map.groupBy(hotels,h=>h.city).values()].filter(list=>list.length>1).flatMap(list=>{
    const paid=new Set(list.length<4?list.slice(0,2):list.filter((_,i)=>i%2===0))
    for(const key of wishes){
      const having=list.filter(h=>listed(h.facilities,key)),short=2-having.filter(h=>paid.has(h)).length
      for(const h of having.filter(h=>!paid.has(h)).slice(0,Math.max(0,short)))paid.add(h)
    }
    return [...paid]
  })
  const startsAt=new Date(+today-7*3600000),endsAt=new Date(+startsAt+days*86400000)
  const {count}=await db.adCampaign.createMany({skipDuplicates:true,data:chosen.map(h=>({id:uuid('ad|'+h.id),hotelId:h.id,startsAt,endsAt}))})
  return {hotels:hotels.length,campaigns:chosen.length,added:count}
}
