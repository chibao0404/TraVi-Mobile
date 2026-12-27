import {z} from 'zod'
import type {Criteria} from './criteria'

export const filters={mandatory:[] as string[],preferences:[] as Criteria['preferences'],sort:'RELEVANCE'}
export const sorts=[['RELEVANCE','Phù hợp','star-outline'],['PRICE_ASC','Tổng giá tăng dần','sort-ascending'],['DISTANCE_ASC','Gần trung tâm nhất','map-marker-outline']] as const
export type Filter=typeof filters&{rooms?:number}
export const nextDay=(iso:string,delta:number)=>new Date(Date.parse(iso)+delta*86400000).toISOString().slice(0,10)
export function range(start:string,end:string,day:string){
  return !start||end||day<start?{checkIn:day,checkOut:''}:{checkIn:start,checkOut:day}
}
export const accept=(sent:number,current:number,received:number,expected:number)=>sent===current&&received===expected
export function canCompare(ids:string[],allowed:string[],stale:boolean){
  return !stale&&ids.length>=2&&ids.length<=3&&new Set(ids).size===ids.length&&ids.every(x=>allowed.includes(x))
}
const id=z.string().uuid(),integer=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const time=z.string().datetime({offset:true})
export const locations=z.object({items:z.array(z.object({id,label:z.string(),timezone:z.string()}))})
const km=z.number().nonnegative().nullish()
/** Nothing is shown when the position is unknown. */
export const centerText=(n?:number|null,name?:string|null)=>n==null?'':'Cách trung tâm'+(name?' ('+name+')':'')+' khoảng '+n.toLocaleString('vi-VN')+' km'
/** A search around a point shows the distance to that point instead of the centre. */
const near=z.object({label:z.string(),distanceKm:z.number().nonnegative().nullable()}).optional()
export function whereText(x:{near?:{label:string,distanceKm:number|null},distanceToCenterKm?:number|null}){
  if(!x.near)return centerText(x.distanceToCenterKm)
  const {label,distanceKm:n}=x.near
  return n===null?'Chưa rõ khoảng cách tới '+label:n<.1?'Ngay tại '+label:'Cách '+label+' khoảng '+n.toLocaleString('vi-VN')+' km'
}
export const placesSchema=z.object({items:z.array(z.object({kind:z.enum(['CITY','ATTRACTION','HOTEL','RESTAURANT']),id,name:z.string(),address:z.string().nullable(),
  locationId:id,locationLabel:z.string(),latitude:z.number(),longitude:z.number(),
  /** The best Flash Sale running there now. */
  sale:z.object({roomId:id,roomName:z.string(),percentOff:integer,from:z.string(),to:z.string(),endsAt:time}).optional()})).max(10)})
export type Place=z.infer<typeof placesSchema>['items'][number]
export const hotelSchema=z.object({id,name:z.string(),description:z.string().nullable(),address:z.string(),
  location:z.object({label:z.string()}),latitude:z.number().nullish(),longitude:z.number().nullish(),checkInTime:z.string(),checkOutTime:z.string(),facilities:z.array(z.string()).optional(),roomIds:z.array(id),centerName:z.string().nullish(),distanceToCenterKm:km})
export const roomSchema=z.object({id,hotelId:id,name:z.string(),description:z.string().nullable(),version:integer,
  capacity:integer,beds:z.array(z.object({type:z.enum(['KING','QUEEN','DOUBLE','SINGLE','SOFA']),count:integer,option:integer.optional()})).optional(),active:z.boolean(),images:z.array(z.object({id,roomId:id,alt:z.string(),version:integer})),
  policy:z.object({id,version:integer,summary:z.string()}),
  attributes:z.array(z.object({attribute:z.string(),value:z.boolean().nullable(),provenance:z.enum(['CATALOG_VERIFIED','CURATED_VISUAL','UNKNOWN'])}))
}).refine(r=>r.images.every(i=>i.roomId===r.id))
const flashPrice=z.object({id,percentOff:integer,endsAt:time,originalTotalVnd:integer,
  nights:z.array(z.object({date:z.string(),originalTotalVnd:integer}))})
export type FlashPrice=z.infer<typeof flashPrice>
const card=z.object({room:roomSchema,hotelName:z.string(),distanceToCenterKm:km,near,availabilityCheckedAt:time,
  matched:z.array(z.string()),unmatched:z.array(z.string()),unknown:z.array(z.string()),
  price:z.object({currency:z.literal('VND'),includesTaxAndFees:z.literal('YES'),totalVnd:integer,
    flashSale:flashPrice.optional(),nights:z.array(z.object({date:z.string(),totalVnd:integer})).min(1).max(366)})})
export type HotelRoom=z.infer<typeof hotelRoomsSchema>['rooms'][number]
/** A policy is one rule per line. Lists and cards only have space for the first. */
export const shortPolicy=(summary:string)=>summary.split('\n')[0]
const combo=z.object({hotelName:z.string(),distanceToCenterKm:km,near,roomCount:integer.min(2),guests:integer,totalVnd:integer,matched:z.array(z.string()),flashSale:flashPrice.optional(),
  rooms:z.array(z.object({room:roomSchema,quantity:integer.min(1),guests:integer,totalVnd:integer,percentOff:integer.optional(),originalTotalVnd:integer.optional()})).min(1).max(3)})
  .refine(x=>x.rooms.reduce((n,r)=>n+r.totalVnd,0)===x.totalVnd&&x.rooms.reduce((n,r)=>n+r.quantity,0)===x.roomCount)
export type Combo=z.infer<typeof combo>
/** Every room of one hotel. A room without an offer has no free night left for these dates. */
export const hotelRoomsSchema=z.object({contextRevision:integer,rooms:z.array(z.object({room:roomSchema,offer:card.nullable()})).max(100),
  /** Ways to house the whole group there. */
  combos:z.array(combo).max(6).optional()})
export type HotelCard={room:Room,hotelName:string}
export type RoomPick={roomId:string,quantity:number}
export const picks=(x:Combo):RoomPick[]=>x.rooms.map(r=>({roomId:r.room.id,quantity:r.quantity}))
export const resultSchema=z.object({resultSetId:id,contextRevision:integer,items:z.array(card).max(20),combos:z.array(combo).max(6).optional(),expiresAt:time,nextCursor:z.string().nullable()})
const homeItem=z.object({room:roomSchema,hotelName:z.string(),location:z.object({id,label:z.string()}),nightlyFromVnd:integer,
  reasons:z.array(z.enum(['LOCATION','PREFERENCE','BUDGET','SAVED'])),matched:z.array(z.string()),weeklyBookings:integer,weeklySaves:integer,highlights:z.array(z.string()).max(4).optional(),
  cover:z.object({id,version:integer.min(1),alt:z.string()}).nullable()})
export const homeSchema=z.object({personalized:z.boolean(),recommended:z.array(homeItem).max(8),hot:z.array(homeItem).max(8),nextCursor:z.string().nullable()})
/** The hotels after the first page. */
export const homePageSchema=z.object({items:z.array(homeItem).max(8),nextCursor:z.string().nullable()})
const flashItem=z.object({id,room:roomSchema,hotelName:z.string(),location:z.object({id,label:z.string()}),percentOff:integer,
  originalNightlyVnd:integer,nightlyFromVnd:integer,stayFrom:z.string(),stayTo:z.string(),nights:z.array(z.string()),quota:integer.min(1),remaining:integer,booked:z.boolean()})
export const flashSchema=z.object({serverTime:time,slots:z.array(z.object({startsAt:time,endsAt:time,items:z.array(flashItem).min(1).max(10)})).max(4)})
export const calendarSchema=z.object({roomId:id,month:z.string(),percentOff:integer.nullable(),days:z.array(z.object({date:z.string(),available:z.boolean(),
  originalVnd:integer,totalVnd:integer,flash:z.boolean(),holiday:z.string().nullable(),kind:z.enum(['WEEKDAY','WEEKEND','HOLIDAY'])})).max(31)})
export type CalendarDay=z.infer<typeof calendarSchema>['days'][number]
/** Short price for a calendar cell, such as 635k or 1,27tr. */
export const shortVnd=(n:number)=>n<1000000?Math.round(n/1000)+'k':String(Math.round(n/10000)/100).replace('.',',')+'tr'
export type FlashItem=z.infer<typeof flashItem>
export type FlashFeed=z.infer<typeof flashSchema>
export type HomeItem=z.infer<typeof homeItem>
export type HomeFeed=z.infer<typeof homeSchema>
export type Result=z.infer<typeof resultSchema>
export type Room=z.infer<typeof roomSchema>
export type Hotel=z.infer<typeof hotelSchema>
export function signature(c:Criteria){
  return JSON.stringify([c.locationId,c.checkIn,c.checkOut,c.guests,c.budgetTotalVnd,c.sort,c.mandatory,c.rooms??0,
    c.preferences.map(p=>[p.attribute,p.value,p.source,p.analysisId]),...(c.near?[c.near.latitude,c.near.longitude,c.near.label]:[])])
}
export function validResult(value:unknown,criteria:Criteria){
  const parsed=resultSchema.safeParse(value)
  if(!parsed.success||!criteria.checkIn||!criteria.checkOut)return false
  try{
    if(signature((value as {criteria:Criteria}).criteria)!==signature(criteria))return false
    return parsed.data.items.every(x=>x.room.active&&x.price.nights.length===(Date.parse(criteria.checkOut!)-Date.parse(criteria.checkIn!))/86400000&&
      x.price.nights.every((n,i)=>n.date===nextDay(criteria.checkIn!,i))&&x.price.nights.reduce((n,d)=>n+d.totalVnd,0)===x.price.totalVnd)
  }catch{return false}
}
export type Page='start'|'sale'|'results'|'compare'|'room'|'hotel'
export type Browse={/** A hotel the assistant suggested. It opens even when the current search no longer returns it. */card?:HotelCard,/** Combos of the open hotel, priced now. */combos?:Combo[],/** The hotel page was opened first, by its name. */hotelFirst?:boolean,refreshResults?:boolean,ready?:boolean,page:Page,origin:'start'|'sale'|'results'|'compare',/** The room was opened from the assistant, so Back returns there. */fromChat?:boolean,saleSlot?:string,result?:Result,roomId?:string,offer?:{roomId:string,price:Result['items'][number]['price']|null},scroll:number,key?:string,dirty:boolean,contextId?:string}
export const start:Browse={page:'start',origin:'results',scroll:0,dirty:false}
export function toggle(ids:string[],id:string){
  return ids.includes(id)?ids.filter(x=>x!==id):ids.length===3?ids:[...ids,id]
}
