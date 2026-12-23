import type {Criteria} from '../sl01/session'
import {z} from 'zod'
export const filters={mandatory:[] as string[],preferences:[] as Criteria['preferences'],sort:'RELEVANCE'}
export type Filter=typeof filters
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
export const hotelSchema=z.object({id,name:z.string(),description:z.string().nullable(),address:z.string(),
  location:z.object({label:z.string()}),checkInTime:z.string(),checkOutTime:z.string(),roomIds:z.array(id)})
export const roomSchema=z.object({id,hotelId:id,name:z.string(),description:z.string().nullable(),version:integer,
  capacity:integer,active:z.boolean(),images:z.array(z.object({id,roomId:id,alt:z.string(),version:integer})),
  policy:z.object({id,version:integer,summary:z.string()}),
  attributes:z.array(z.object({attribute:z.string(),value:z.boolean().nullable(),provenance:z.enum(['CATALOG_VERIFIED','CURATED_VISUAL','UNKNOWN'])}))
}).refine(r=>r.images.every(i=>i.roomId===r.id))
const card=z.object({room:roomSchema,hotelName:z.string(),availabilityCheckedAt:time,
  matched:z.array(z.string()),unmatched:z.array(z.string()),unknown:z.array(z.string()),
  price:z.object({currency:z.literal('VND'),includesTaxAndFees:z.literal('YES'),totalVnd:integer,
    nights:z.array(z.object({date:z.string(),totalVnd:integer})).min(1).max(366)})})
export const resultSchema=z.object({resultSetId:id,contextRevision:integer,items:z.array(card).max(20),expiresAt:time,nextCursor:z.string().nullable()})
export type Result=z.infer<typeof resultSchema>
export type Room=z.infer<typeof roomSchema>
export type Hotel=z.infer<typeof hotelSchema>
export function signature(c:Criteria){
  return JSON.stringify([c.locationId,c.checkIn,c.checkOut,c.guests,c.budgetTotalVnd,c.sort,c.mandatory,
    c.preferences.map(p=>[p.attribute,p.value,p.source,p.analysisId])])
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
export type Page='start'|'results'|'compare'|'room'|'hotel'
export type Browse={refreshResults?:boolean,ready?:boolean,page:Page,origin:'results'|'compare',result?:Result,roomId?:string,scroll:number,key?:string,dirty:boolean,contextId?:string}
export const start:Browse={page:'start',origin:'results',scroll:0,dirty:false}
