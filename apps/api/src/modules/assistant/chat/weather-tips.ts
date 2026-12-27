import {minutes,rainy} from '../../trips/scheduler.js'
import {valid} from '../model/json-schema.js'
import {choice,list,object,or} from './trip-reader.js'

// The model proposes what to do about the weather of a booked stay. The server checks every proposal against
// the forecast, the opening hours and the booking, then either uses it or asks once more with the reasons.
export const items=['UMBRELLA','JACKET','SUN'] as const
type Kind='VISIT'|'PACK'|'DATE_CHANGE'
export type Tip={day:string,kind:Kind,place:string|null,instead:string|null,item:typeof items[number]|null}
export type WeatherDay={alias:string,date:string,rain:number|null,minC:number|null,maxC:number|null,heavy:boolean,from:string,to:string}
export type WeatherPlace={alias:string,name:string,outdoor:boolean,open:string[][]|null}
export type Rejected=Pick<Tip,'day'|'kind'|'place'>&{reason:string}
export type WeatherAsk={version:'weather-v1',text:string,days:WeatherDay[],places:WeatherPlace[],
  /** Outdoor stops the guest already saved for these days. */
  planned:{alias:string,day:string,name:string}[],canChangeDates:boolean,accepted:Tip[],rejected:Rejected[]}
export type WeatherPort=(input:WeatherAsk,signal:AbortSignal)=>Promise<unknown>
const alias={type:'string',maxLength:4}
export const tipSchema=object({version:choice('weather-v1'),tips:list(object({day:alias,kind:choice('VISIT','PACK','DATE_CHANGE'),place:or(alias),instead:or(alias),item:or(choice(...items))}),6)})
export const wet=40,cold=18,hot=32
/** Most of the stay is spoiled, which is the only reason to suggest other dates. */
export const spoiled=(days:WeatherDay[])=>days.length>0&&days.filter(d=>d.heavy||(d.rain??0)>=80).length*2>days.length
/** Hours on this day when the place is open, or null when it does not fit. Unknown hours are not promised. */
export function openOn(day:WeatherDay,place:WeatherPlace){
  return place.open?.find(([a,b])=>Math.min(minutes(b),minutes(day.to))-Math.max(minutes(a),minutes(day.from))>=60)??null
}
/** Why a proposal cannot be shown, or null when the data supports it. */
export function reject(tip:Tip,{days,places,planned,canChangeDates}:WeatherAsk,kept:Tip[]):string|null{
  const day=days.find(d=>d.alias===tip.day)
  if(!day)return 'UNKNOWN_DAY'
  if(tip.kind==='DATE_CHANGE')return !canChangeDates||!spoiled(days)?'NOT_SEVERE':kept.some(k=>k.kind==='DATE_CHANGE')?'DUPLICATE':null
  if(tip.kind==='PACK'){
    if(!tip.item)return 'NO_ITEM'
    if(kept.some(k=>k.item===tip.item))return 'DUPLICATE'
    return tip.item==='UMBRELLA'&&(day.rain??0)>=wet||tip.item==='JACKET'&&day.minC!==null&&day.minC<=cold||tip.item==='SUN'&&day.maxC!==null&&day.maxC>=hot?null:'NOT_NEEDED'
  }
  const place=places.find(p=>p.alias===tip.place)
  if(!place)return 'UNKNOWN_PLACE'
  if(day.rain===null)return 'NO_FORECAST'
  // A day that needs an umbrella is not one to send the guest outdoors, even below the rainy mark.
  if(place.outdoor?day.rain>=wet||day.heavy:day.rain<rainy&&!day.heavy)return place.outdoor?'OUTDOOR_IN_RAIN':'NOT_NEEDED'
  if(!openOn(day,place))return 'CLOSED_THEN'
  if(tip.instead&&(place.outdoor||!planned.some(p=>p.alias===tip.instead&&p.day===day.alias)))return 'NOT_PLANNED'
  return kept.some(k=>k.place===tip.place||k.kind==='VISIT'&&k.day===tip.day||tip.instead&&k.instead===tip.instead)?'DUPLICATE':null
}
/** Sorts one reply into what can be shown and what goes back with a reason. */
export function sift(raw:unknown,ask:WeatherAsk){
  const tips=(raw as {tips?:unknown}|null)?.tips
  const full={version:'weather-v1',tips:Array.isArray(tips)?tips.slice(0,6).map(t=>({place:null,instead:null,item:null,...t as object})):tips}
  if(!valid(tipSchema,full))throw Error('INVALID_TIPS')
  const kept=[...ask.accepted],rejected:Rejected[]=[]
  for(const tip of full.tips as Tip[]){
    const reason=reject(tip,ask,kept)
    if(!reason)kept.push(tip)
    else if(reason!=='DUPLICATE')rejected.push({day:tip.day,kind:tip.kind,place:tip.place,reason})
  }
  return {kept:kept.slice(0,6),rejected}
}
/** A rainy day still without anything to do indoors, although some place would fit. */
export const unsolved=(ask:WeatherAsk,kept:Tip[])=>ask.days.some(d=>((d.rain??0)>=rainy||d.heavy)&&!kept.some(k=>k.kind==='VISIT'&&k.day===d.alias)&&
  ask.places.some(p=>!p.outdoor&&openOn(d,p)&&!kept.some(k=>k.place===p.alias)))
/** Local stand-in for the model, also used when it does not answer in time. */
export function basicTips(ask:WeatherAsk):{version:'weather-v1',tips:Tip[]}{
  const kept=[...ask.accepted],tips:Tip[]=[]
  const add=(tip:Tip)=>{if(tips.length<6&&!reject(tip,ask,kept)){kept.push(tip);tips.push(tip);return true}return false}
  const none={place:null,instead:null,item:null}
  for(const d of ask.days)if((d.rain??0)>=rainy||d.heavy){
    const instead=ask.planned.find(p=>p.day===d.alias)?.alias??null
    ask.places.some(p=>!p.outdoor&&add({...none,day:d.alias,kind:'VISIT',place:p.alias,instead}))
  }
  for(const item of items)ask.days.some(d=>add({...none,day:d.alias,kind:'PACK',item}))
  if(ask.days[0])add({...none,day:ask.days[0].alias,kind:'DATE_CHANGE'})
  return {version:'weather-v1',tips}
}
export const fixtureWeather:WeatherPort=async ask=>basicTips(ask)
