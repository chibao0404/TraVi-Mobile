import {Controller,Get,Query} from '@nestjs/common'
import {PrismaClient,type Location} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {fail,envelope,matches} from './identity.js'

const DAY=86400000,TTL=3600000
const fields=['weather_code','precipitation_probability_max','temperature_2m_min','temperature_2m_max']
type Day={date:string,rainProbabilityPct:number|null,weatherCode:number|null,temperatureMinC:number|null,temperatureMaxC:number|null}
type Adapter={source:'FIXTURE'|'OPEN_METEO',read:(location:Location,at:Date)=>Promise<Day[]>}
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
function validate(rows:Day[]){
  if(!Array.isArray(rows)||!rows.length||rows.length>16)throw Error('days')
  const seen=new Set<string>()
  const days=rows.map(({date,weatherCode:w,rainProbabilityPct:r,temperatureMinC:l,temperatureMaxC:h})=>{
    if(!valid(date)||seen.has(date)||[w,r,l,h].some(x=>x!==null&&!Number.isFinite(x))||
      w!==null&&(!Number.isInteger(w)||w<0||w>99)||r!==null&&(!Number.isInteger(r)||r<0||r>100)||
      l!==null&&h!==null&&l>h)throw Error('day')
    seen.add(date)
    return {date,weatherCode:w,rainProbabilityPct:r,temperatureMinC:l,temperatureMaxC:h}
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
export function openMeteo(send:typeof fetch):Adapter{
  return {source:'OPEN_METEO',async read({latitude,longitude,timezone}){
    const params=new URLSearchParams({latitude:String(latitude),longitude:String(longitude),timezone,
      forecast_days:'16',temperature_unit:'celsius',daily:fields.join(',')})
    const response=await send('https://api.open-meteo.com/v1/forecast?'+params,{signal:AbortSignal.timeout(7000),redirect:'error'})
    if(!response.ok)throw Error('provider')
    const {daily:d,daily_units:u,timezone:zone}=await response.json()
    if(zone!==timezone||!Array.isArray(d?.time)||u?.time!=='iso8601'||fields.some((k,i)=>
      !Array.isArray(d[k])||d[k].length!==d.time.length||u[k]!==['wmo code','%','°C','°C'][i]))throw Error('shape')
    return validate(d.time.map((date:string,i:number)=>({date,weatherCode:d.weather_code[i],
      rainProbabilityPct:d.precipitation_probability_max[i],temperatureMinC:d.temperature_2m_min[i],temperatureMaxC:d.temperature_2m_max[i]})))
  }}
}
// Only the explicit smoke harness opts in. Nest and CI always use the fixture.
export function smokeAdapter(){
  if(process.env.WEATHER_LIVE_ENABLED!=='true'||process.env.CI)throw Error('live disabled')
  let left=1
  return openMeteo((url,init)=>{if(left--<=0)throw Error('request limit');return fetch(url,init)})
}
type Snapshot={days:Day[],fetchedAt:Date,sourceTime:Date|null,stale:boolean}
export class WeatherService {
  private flights=new Map<string,Promise<Snapshot|null>>()
  private cooldown=new Map<string,number>()
  constructor(private db:PrismaClient,private adapter:Adapter=fixture(),private clock=()=>new Date()){}
  private async refresh(location:Location,key:string):Promise<Snapshot|null>{
    const where={locationId:location.id,timezone:location.timezone,source:this.adapter.source}
    const row=await this.db.forecastSnapshot.findFirst({where,orderBy:{fetchedAt:'desc'}})
    let prior:Snapshot|null=null
    const now=this.clock()
    if(row&&row.fetchedAt<=now){
      try{
        prior={days:validate(row.days as Day[]),fetchedAt:row.fetchedAt,sourceTime:row.sourceTime,
          stale:row.expiresAt<=now||+now-+row.fetchedAt>=TTL}
      }catch{/* Ignore invalid stored data. */}
    }
    if(prior&&!prior.stale||+now<(this.cooldown.get(key)??0))return prior
    let days:Day[]
    try{days=validate(await this.adapter.read(location,now))}
    catch{this.cooldown.set(key,+this.clock()+5000);return prior}
    const fetchedAt=this.clock()
    await this.db.forecastSnapshot.create({data:{...where,id:randomUUID(),days,fetchedAt,expiresAt:new Date(+fetchedAt+TTL)}})
    return {days,fetchedAt,sourceTime:null,stale:false}
  }
  async get(q:Record<string,unknown>){
    const {locationId,contextRevision:r}=q
    if(Object.keys(q).some(k=>!['locationId','checkIn','checkOut','contextRevision'].includes(k))||
      typeof locationId!=='string'||!matches({type:'string',format:'uuid'},locationId)||
      r!==undefined&&(typeof r!=='string'||!/^\d{1,10}$/.test(r)||+r<1||+r>2147483647))fail(400,'INVALID_INPUT')
    const checkIn=(q.checkIn??null) as string|null,checkOut=(q.checkOut??null) as string|null
    const dates=range(checkIn,checkOut)
    const location=await this.db.location.findUnique({where:{id:locationId}})
    if(!location)fail(404,'NOT_FOUND')
    const {timezone}=location,source=this.adapter.source
    const key=[location.id,timezone,source].join('|')
    let snapshot:Snapshot|null=null
    if(dates.length){
      let flight=this.flights.get(key)
      if(!flight){
        flight=this.refresh(location,key).finally(()=>this.flights.delete(key))
        this.flights.set(key,flight)
      }
      snapshot=await flight
    }
    const days=snapshot?.days.filter(d=>dates.includes(d.date))??[]
    const missingDates=dates.filter(date=>!days.some(d=>d.date===date))
    const coverage=!days.length?'NONE':missingDates.length?'PARTIAL':'FULL'
    const status=!dates.length?'NO_DATE':!snapshot?'ERROR':snapshot.stale?'STALE':
      !days.length?'OUT_OF_RANGE':missingDates.length?'PARTIAL':'COVERED'
    return {locationId,contextRevision:r?Number(r):null,checkIn,checkOut,timezone,days,missingDates,source,coverage,status,
      freshness:!snapshot?'UNAVAILABLE':snapshot.stale?'STALE':'FRESH',
      fetchedAt:snapshot?.fetchedAt.toISOString()??null,sourceTime:snapshot?.sourceTime?.toISOString()??null}
  }
}
@Controller('api/v1/weather')
export class WeatherController{
  constructor(private service:WeatherService){}
  @Get()
  async read(@Query() q:Record<string,unknown>){return envelope(await this.service.get(q))}
}
