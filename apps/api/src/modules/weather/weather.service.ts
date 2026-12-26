import {type Location,PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {matches} from '../../core/contract.js'
import {fail} from '../../core/http.js'
import {type Adapter,type Day,fixture,range,validate} from './weather.adapters.js'

const TTL=3600000
type Snapshot={days:Day[],fetchedAt:Date,sourceTime:Date|null,stale:boolean}
export class WeatherService {
  private flights=new Map<string,Promise<Snapshot|null>>()
  private cooldown=new Map<string,number>()
  constructor(private db:PrismaClient,private adapter:Adapter=fixture(),private clock=()=>new Date()){}
  private async refresh(location:Location,key:string,maxAge=TTL):Promise<Snapshot|null>{
    const where={locationId:location.id,timezone:location.timezone,source:this.adapter.source}
    const row=await this.db.forecastSnapshot.findFirst({where,orderBy:{fetchedAt:'desc'}})
    let prior:Snapshot|null=null
    const now=this.clock()
    if(row&&row.fetchedAt<=now){
      try{
        prior={days:validate(row.days as Day[]),fetchedAt:row.fetchedAt,sourceTime:row.sourceTime,
          stale:row.expiresAt<=now||+now-+row.fetchedAt>=maxAge}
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
  /** One provider call per city at a time, shared by guests and the hourly job. */
  private load(location:Location,maxAge?:number){
    const key=[location.id,location.timezone,this.adapter.source].join('|')
    let flight=this.flights.get(key)
    if(!flight){
      flight=this.refresh(location,key,maxAge).finally(()=>this.flights.delete(key))
      this.flights.set(key,flight)
    }
    return flight
  }
  /** Keeps every city's forecast stored, so a guest reads it without waiting for the provider. */
  keepFresh(){
    const run=async()=>{
      for(const location of await this.db.location.findMany({orderBy:{id:'asc'}}))await this.load(location,TTL-300000)
    }
    const safe=()=>void run().catch(e=>console.warn('weather.refresh_failed',(e as Error).message))
    safe()
    setInterval(safe,TTL).unref()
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
    const snapshot=dates.length?await this.load(location):null
    const days=snapshot?.days.filter(d=>dates.includes(d.date)).map(({gustKmh:_g,rainMm:_r,...d})=>d)??[]
    const missingDates=dates.filter(date=>!days.some(d=>d.date===date))
    const coverage=!days.length?'NONE':missingDates.length?'PARTIAL':'FULL'
    const status=!dates.length?'NO_DATE':!snapshot?'ERROR':snapshot.stale?'STALE':
      !days.length?'OUT_OF_RANGE':missingDates.length?'PARTIAL':'COVERED'
    return {locationId,contextRevision:r?Number(r):null,checkIn,checkOut,timezone,days,missingDates,source,coverage,status,
      freshness:!snapshot?'UNAVAILABLE':snapshot.stale?'STALE':'FRESH',
      fetchedAt:snapshot?.fetchedAt.toISOString()??null,sourceTime:snapshot?.sourceTime?.toISOString()??null}
  }
}
