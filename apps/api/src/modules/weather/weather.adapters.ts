import type {Location} from '@prisma/client'
import {fail} from '../../core/http.js'

const DAY=86400000
const extras=['wind_gusts_10m_max','precipitation_sum'],extraUnits=['km/h','mm']
const fields=['weather_code','precipitation_probability_max','temperature_2m_min','temperature_2m_max']
export type Day={date:string,rainProbabilityPct:number|null,weatherCode:number|null,temperatureMinC:number|null,temperatureMaxC:number|null,
  /** Used by weather notices only. The weather API does not return them. */
  gustKmh?:number|null,rainMm?:number|null}
export type Adapter={source:'FIXTURE'|'OPEN_METEO',read:(location:Location,at:Date)=>Promise<Day[]>}
function valid(date:unknown):date is string{
  return typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date
}
const iso=(n:number)=>new Date(n).toISOString().slice(0,10)
export function range(start:string|null,end:string|null){
  if(start!==null&&!valid(start)||end!==null&&!valid(end))fail(400,'INVALID_INPUT')
  if(!start||!end)return []
  const nights=(Date.parse(end)-Date.parse(start))/DAY
  if(nights<1||nights>366)fail(400,'INVALID_INPUT')
  return Array.from({length:nights+1},(_,i)=>iso(Date.parse(start)+i*DAY))
}
export function validate(rows:Day[]){
  if(!Array.isArray(rows)||!rows.length||rows.length>16)throw Error('days')
  const seen=new Set<string>()
  const days=rows.map(({date,weatherCode:w,rainProbabilityPct:r,temperatureMinC:l,temperatureMaxC:h,gustKmh,rainMm})=>{
    if([gustKmh,rainMm].some(x=>x!=null&&(!Number.isFinite(x)||x<0||x>3000))||!valid(date)||seen.has(date)||[w,r,l,h].some(x=>x!==null&&!Number.isFinite(x))||
      w!==null&&(!Number.isInteger(w)||w<0||w>99)||r!==null&&(!Number.isInteger(r)||r<0||r>100)||
      [l,h].some(t=>t!==null&&(t< -100||t>70))||l!==null&&h!==null&&l>h)throw Error('day')
    seen.add(date)
    return {date,weatherCode:w,rainProbabilityPct:r,temperatureMinC:l,temperatureMaxC:h,...(gustKmh!=null?{gustKmh}:{}),...(rainMm!=null?{rainMm}:{})}
  }).filter(d=>Object.values(d).slice(1).some(x=>x!==null))
  if(!days.length)throw Error('empty')
  return days.sort((a,b)=>a.date.localeCompare(b.date))
}
export function fixture(anchor?:string):Adapter{
  return {source:'FIXTURE',async read(location,now){
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:location.timezone}).format(now)
    return [80,30,20].map((rainProbabilityPct,i)=>({
      date:iso((anchor?Date.parse(anchor):Date.parse(today)+4*DAY)+i*DAY),
      rainProbabilityPct,weatherCode:[61,3,1][i],temperatureMinC:null,temperatureMaxC:null
    }))
  }}
}
export function openMeteo(send:typeof fetch,detailed=false):Adapter{
  return {source:'OPEN_METEO',async read({latitude,longitude,timezone}){
    const params=new URLSearchParams({latitude:String(latitude),longitude:String(longitude),timezone,
      forecast_days:'16',temperature_unit:'celsius',daily:[...fields,...(detailed?extras:[])].join(',')})
    const response=await send('https://api.open-meteo.com/v1/forecast?'+params,{signal:AbortSignal.timeout(7000),redirect:'error'})
    if(!response.ok)throw Error('provider')
    const {daily:d,daily_units:u,timezone:zone}=await response.json()
    if(zone!==timezone||!Array.isArray(d?.time)||u?.time!=='iso8601'||fields.some((k,i)=>
      !Array.isArray(d[k])||d[k].length!==d.time.length||u[k]!==['wmo code','%','°C','°C'][i]))throw Error('shape')
    // Missing or odd extra values never cost the guest the forecast itself.
    const extra=(k:number,i:number)=>detailed&&u[extras[k]]===extraUnits[k]&&Number.isFinite(d[extras[k]]?.[i])?d[extras[k]][i]:undefined
    return validate(d.time.map((date:string,i:number)=>({date,weatherCode:d.weather_code[i],
      rainProbabilityPct:d.precipitation_probability_max[i],temperatureMinC:d.temperature_2m_min[i],temperatureMaxC:d.temperature_2m_max[i],
      gustKmh:extra(0,i),rainMm:extra(1,i)})))
  }}
}
// Legacy smoke has no separate network allowance.
export function smokeAdapter():Adapter{throw Error('live disabled')}
