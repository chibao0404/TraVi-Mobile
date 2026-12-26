import {matches,schemas} from '../../core/contract.js'
import {fail} from '../../core/http.js'

export type QueryParams=Record<string,string|string[]>
export type Near={latitude:number,longitude:number,label:string}
export type Criteria={locationId:string,checkIn:string,checkOut:string,guests:number,budgetTotalVnd:number|null,
  /** Exact number of rooms in one hotel. Without it, TraVi picks one room, or a combo when none is big enough. */
  rooms?:number,
  /** The point the guest searched around. locationId stays the city it belongs to. */
  near?:Near,
  mandatory:string[],preferences:{attribute:string,value:boolean,source:string,analysisId:string|null}[],sort:string}
/** Another city makes the old point meaningless. */
export function inCity<T extends {locationId:string|null,near?:Near}>(c:T,locationId:string):T{
  if(c.locationId===locationId)return c
  const {near:_,...rest}=c
  return {...rest,locationId} as T
}
export const invalid=(field:string):never=>fail(400,'INVALID_INPUT',field)
export function uuid(id:string){
  if(!matches({type:'string',format:'uuid'},id))invalid('id')
  return id
}
export function integer(v:unknown,field:string,min=1,max=2147483647){
  if(typeof v!=='string'||!/^\d+$/.test(v)||+v<min||+v>max)return invalid(field)
  return +v
}
export function pageArgs(q:QueryParams,cap:number){
  if(q.cursor!==undefined&&(typeof q.cursor!=='string'||!q.cursor||q.cursor.length>512))invalid('cursor')
  return {limit:q.limit===undefined?20:integer(q.limit,'limit',1,cap),cursor:q.cursor as string|undefined}
}
export function parse(q:QueryParams){
  for(const key of Object.keys(q))if(!Object.hasOwn(schemas.Criteria.properties,key)&&!['cursor','limit','contextRevision'].includes(key))invalid(key.slice(0,80))
  // A position never travels in an address. Only a saved context carries it.
  if(q.near!==undefined)invalid('near')
  const list=(key:string)=>[q[key]??[]].flat()
  return {locationId:q.locationId,checkIn:q.checkIn,checkOut:q.checkOut,sort:q.sort??'RELEVANCE',
    guests:integer(q.guests,'guests',1,20),budgetTotalVnd:q.budgetTotalVnd===undefined?null:integer(q.budgetTotalVnd,'budgetTotalVnd',0,Number.MAX_SAFE_INTEGER),
    ...(q.rooms===undefined?{}:{rooms:integer(q.rooms,'rooms',1,8)}),
    mandatory:list('mandatory'),preferences:list('preferences').map(attribute=>({attribute,value:true,source:'FORM',analysisId:null}))}
}
export function validate(value:unknown):asserts value is Criteria{
  const c=value as Criteria
  for(const [field,rule] of Object.entries(schemas.Criteria.properties)){
    if(c[field as keyof Criteria]===undefined&&!schemas.Criteria.required.includes(field))continue
    if(!matches(rule,c[field as keyof Criteria]))invalid(field)
  }
  for(const key of ['locationId','checkIn','checkOut','guests'] as const)if(!c[key])invalid(key)
  if(new Set(c.mandatory).size!==c.mandatory.length)invalid('mandatory')
  if(new Set(c.preferences.map(x=>x.attribute)).size!==c.preferences.length||
    c.preferences.some(p=>!p.value&&c.mandatory.includes(p.attribute)))invalid('preferences')
  if(c.rooms&&c.rooms>c.guests)invalid('rooms')
  const nights=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
  if(nights<1||nights>366)invalid('checkOut')
}
