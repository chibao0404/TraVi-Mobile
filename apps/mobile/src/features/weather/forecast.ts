import {placeName} from '../../core/places'
import {session} from '../../core/session/native'
import {belongs,type Forecast,identity,type Origin,timeline} from '../../domain/weather'
import {dates} from '../../shared/ui/labels'
import {localServer} from '../../core/server'

// Metro inlines the public profile at bundle time. Routes never supply it.
const expected=(o:Origin)=>o.mode??(localServer&&process.env.EXPO_PUBLIC_WEATHER_SOURCE==='OPEN_METEO'?'OPEN_METEO':'FIXTURE')
export const keyOf=(o:Origin)=>identity(o,session.generation,session.port.uid(),expected(o))
export const label=(o:Origin)=>placeName(o.locationId)??'Điểm đến'
export const time=(value:string,zone:string)=>new Intl.DateTimeFormat('vi-VN',{
  timeZone:zone,hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'
}).format(new Date(value))
export type Props={origin:Origin,choose?:()=>void,context?:string}
export const source=(f:Forecast)=>f.source==='FIXTURE'?'Dữ liệu mô phỏng':'Open-Meteo'
export const short=(date:string)=>date.slice(8)+'/'+date.slice(5,7)
export function period(o:Origin,compact=false){
  const a=o.checkIn,b=o.checkOut
  if(!a||!b)return 'Chưa chọn ngày'
  if(a.slice(0,4)!==b.slice(0,4))return dates(a,b)
  return (a.slice(0,7)===b.slice(0,7)?a.slice(8):short(a))+' – '+short(b)+(compact?'':'/'+b.slice(0,4))
}
export const matches=(o:Origin,f:Forecast)=>!!f&&belongs(o,f)&&f.source===expected(o)
export function valid(o:Origin,f:Forecast){
  if(!matches(o,f)||!o.checkIn||!o.checkOut||!f.fetchedAt||!Number.isFinite(Date.parse(f.fetchedAt))||
    f.timezone!=='Asia/Ho_Chi_Minh'||!Array.isArray(f.days)||!Array.isArray(f.missingDates))return false
  const rows=timeline(f)
  const start=Date.parse(o.checkIn)
  return rows.length===(Date.parse(o.checkOut)-start)/86400000+1&&
    rows.every(({date},i)=>Date.parse(date)===start+i*86400000)&&
    f.days.every(d=>[d.weatherCode,d.temperatureMinC,d.temperatureMaxC,d.rainProbabilityPct].every(v=>v===null||Number.isFinite(v))&&
      (d.rainProbabilityPct===null||d.rainProbabilityPct>=0&&d.rainProbabilityPct<=100))&&
    f.coverage===(!f.days.length?'NONE':f.missingDates.length?'PARTIAL':'FULL')&&
    (f.freshness==='STALE'?f.status==='STALE':f.freshness==='FRESH'&&
      f.status===(!f.days.length?'OUT_OF_RANGE':f.missingDates.length?'PARTIAL':'COVERED'))
}
export function cached(o:Origin,key:string){
  const f=session.privateCache.get('forecast:'+key) as Forecast|undefined
  if(!f||!valid(o,f))return undefined
  if(f.source==='OPEN_METEO'&&f.fetchedAt&&Date.now()-Date.parse(f.fetchedAt)>=3600000)
    return {...f,status:'STALE' as const,freshness:'STALE' as const}
  return f
}
export function coverage(f:Forecast){
  return f.days.length?'Có dự báo '+f.days.length+'/'+(f.days.length+f.missingDates.length)+' ngày':'Chưa có dự báo cho kỳ này'
}
