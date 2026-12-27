import type {Prisma,PrismaClient} from '@prisma/client'
import {type Cover,coversOf} from '../../catalog/covers.js'

// What makes a hotel stand out, rarest and most wanted first. One line per group, so a hotel never lists three pools.
// Wi-Fi, laundry and the like are left out: nearly every hotel has them, so they tell a guest nothing.
const groups:[RegExp,string][][]=[
  [[/^bãi biển riêng/i,'Bãi biển riêng'],[/^giáp biển/i,'Giáp biển'],[/^gần biển/i,'Gần biển']],
  [[/^tắm khoáng/i,'Tắm khoáng'],[/^tắm bùn/i,'Tắm bùn']],
  [[/^bể bơi vô cực/i,'Bể bơi vô cực'],[/^bể bơi trong nhà/i,'Bể bơi trong nhà'],[/^bể bơi/i,'Bể bơi ngoài trời']],
  [[/^đưa đón sân bay miễn phí/i,'Đón sân bay miễn phí']],
  [[/^sân thượng/i,'Sân thượng']],
  [[/^spa/i,'Spa'],[/^massage/i,'Massage']],
  [[/^sân nướng/i,'Sân nướng BBQ']],
  [[/yoga/i,'Lớp yoga']],
  [[/^sân tennis/i,'Sân tennis'],[/^sân cầu lông/i,'Sân cầu lông']],
  [[/^karaoke/i,'Karaoke']],
  [[/^xông hơi/i,'Xông hơi']],
  [[/^phòng gym/i,'Phòng gym']],
  [[/^thuê xe đạp/i,'Thuê xe đạp']],
  [[/^gần trung tâm/i,'Gần trung tâm']],
  [[/^quầy bar/i,'Quầy bar']],
  [[/^phòng gia đình/i,'Phòng gia đình']],
  [[/^nhà hàng/i,'Nhà hàng']],
  [[/^quán cà phê/i,'Quán cà phê']],
  [[/^bãi đỗ xe/i,'Bãi đỗ xe']],
  [[/^thang máy/i,'Thang máy']]
]
const most=4
/** Up to four facts from the hotel's own list of facilities. Nothing is added that the source page does not state. */
export const highlights=(facilities:readonly string[])=>groups.flatMap(group=>group.find(([name])=>facilities.some(f=>name.test(f)))?.[1]??[]).slice(0,most)

export type RoomFit={roomId:string,reasons:string[],misses:string[],highlights:string[],stars:number|null,cover:Cover|null}
export type About=Pick<RoomFit,'highlights'|'stars'|'cover'>
export async function aboutHotels(db:PrismaClient|Prisma.TransactionClient,ids:string[]):Promise<Map<string,About>>{
  if(!ids.length)return new Map()
  const covers=await coversOf(db,ids),rows=await db.hotel.findMany({where:{id:{in:ids}},select:{id:true,stars:true,facilities:true}})
  return new Map(rows.map(h=>[h.id,{stars:h.stars,cover:covers.get(h.id)??null,highlights:highlights(h.facilities)}]))
}
/** The text of one card. Habits such as "như bạn hay tìm" give way when the hotel has enough of its own to show. */
export function cardFit(roomId:string,about:About|undefined,why:string[],misses:string[]=[]):RoomFit{
  const all=about?.highlights??[],reasons=(all.length>2?why.filter(x=>!/bạn hay (?:tìm|chọn)$/.test(x)):why).slice(0,4)
  const said=reasons.map(x=>x.toLowerCase().replace(/^có /,''))
  return {roomId,reasons,misses:misses.slice(0,3),stars:about?.stars??null,cover:about?.cover??null,
    highlights:all.filter(x=>!said.some(r=>r.includes(x.toLowerCase())||x.toLowerCase().includes(r)))}
}
