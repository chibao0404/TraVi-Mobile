export type Origin={
  mode?:'FIXTURE'|'OPEN_METEO'
  kind:'room'|'hotel'|'stay'|'booking'|'public'
  id:string
  version:number
  contextId?:string
  locationId:string
  checkIn:string|null
  checkOut:string|null
}
export type Forecast={
  locationId:string,contextRevision:number|null,checkIn:string|null,checkOut:string|null,
  source:'FIXTURE'|'OPEN_METEO',timezone:string,fetchedAt:string|null,sourceTime:string|null,
  freshness:'FRESH'|'STALE'|'UNAVAILABLE',coverage:'NONE'|'FULL'|'PARTIAL',
  status:'NO_DATE'|'ERROR'|'COVERED'|'PARTIAL'|'OUT_OF_RANGE'|'STALE',
  missingDates:string[],days:{date:string,weatherCode:number|null,rainProbabilityPct:number|null,
    temperatureMinC:number|null,temperatureMaxC:number|null}[]
}
export const revision=(o:Origin)=>o.contextId?o.version:null
export function identity(o:Origin,generation:number,uid:string|undefined,mode='FIXTURE'){
  return JSON.stringify([mode,generation,uid,o.kind,o.id,o.version,o.contextId,o.locationId,o.checkIn,o.checkOut])
}
export function path(o:Origin){
  const params=['locationId='+encodeURIComponent(o.locationId)]
  if(o.checkIn)params.push('checkIn='+encodeURIComponent(o.checkIn))
  if(o.checkOut)params.push('checkOut='+encodeURIComponent(o.checkOut))
  if(revision(o))params.push('contextRevision='+o.version)
  return 'weather?'+params.join('&')
}
export function belongs(o:Origin,f:Forecast){
  return f.locationId===o.locationId&&f.contextRevision===revision(o)&&f.checkIn===o.checkIn&&f.checkOut===o.checkOut
}
/** Forecasts reach 15 days ahead, so this is the first day a date can have one. */
export const forecastFrom=(date:string)=>new Date(Date.parse(date)-15*86400000).toISOString().slice(0,10)
export function timeline(f:Forecast){
  const days=new Map(f.days.map(d=>[d.date,d]))
  return [...days.keys(),...f.missingDates].sort().map(date=>({date,day:days.get(date)}))
}
export function condition(w:number|null){
  if(w===null)return ''
  if(w===0)return 'Trời quang'
  if(w===1)return 'Ít mây'
  if(w===2||w===3)return 'Nhiều mây'
  if(w===45||w===48)return 'Sương mù'
  if([51,53,55,56,57].includes(w))return 'Mưa phùn'
  if([61,63,65,66,67,80,81,82].includes(w))return 'Mưa'
  if([71,73,75,77,85,86].includes(w))return 'Tuyết'
  if([95,96,99].includes(w))return 'Dông'
  return ''
}
export class RequestGate{
  private seq=0
  issue(key:string){
    const seq=++this.seq
    return (current:string)=>seq===this.seq&&key===current
  }
  cancel(){this.seq++}
}
