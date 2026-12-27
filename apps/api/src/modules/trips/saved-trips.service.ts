import {Injectable} from '@nestjs/common'
import {Prisma,PrismaClient,type SavedTrip} from '@prisma/client'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {fail,missing} from '../../core/http.js'
import {clock,transaction,type Tx} from '../../core/transaction.js'
import {WeatherService} from '../weather/weather.service.js'
import {arrange,type Stop} from './arrange.js'
import {minutes,type Place,rainy} from './scheduler.js'
import {tripCalendar} from './trip-calendar.js'
import {type Plan,placesIn,totals} from './trip-planner.js'

export type TripEdit={expectedVersion:number,title:string,days:string[][]}
const DAY=86400000,linkMinutes=10
const planOf=(row:SavedTrip)=>row.plan as unknown as Plan,json=(plan:Plan)=>JSON.parse(JSON.stringify(plan)) as Prisma.InputJsonValue
const hash=(key:string)=>createHash('sha256').update(key).digest('hex')
const view=(row:SavedTrip,plan=planOf(row))=>({id:row.id,title:row.title,version:row.version,plan,createdAt:row.createdAt.toISOString(),updatedAt:row.updatedAt.toISOString()})
const stops=(plan:Plan)=>plan.days.flatMap(d=>d.items).flatMap(i=>i.place?[{kind:i.kind,place:i.place,reasons:i.reasons}]:[])

@Injectable()
export class SavedTripsService{
  constructor(private readonly db:PrismaClient,private readonly weather:WeatherService){}
  private async own(tx:Tx|PrismaClient,ownerId:string,id:string){return await tx.savedTrip.findFirst({where:{id,ownerId}})??missing()}
  /** Copies the trip from the guest's own answer. The app never sends a plan, so it cannot invent places or prices. */
  save(ownerId:string,turnId:string){
    return transaction(this.db,async tx=>{
      const key={ownerId_turnId:{ownerId,turnId}},kept=await tx.savedTrip.findUnique({where:key})
      if(kept)return view(kept)
      const turn=await tx.conversationTurn.findFirst({where:{id:turnId,ownerId,state:'COMPLETED',expiresAt:{gt:await clock(tx)}},select:{validatedResponse:true}})
      const plan=(turn?.validatedResponse as {trip?:{plan:Plan}}|null)?.trip?.plan
      if(!plan)return missing()
      const nights=(Date.parse(plan.checkOut)-Date.parse(plan.checkIn))/DAY
      // Two taps at once keep one trip.
      await tx.savedTrip.createMany({skipDuplicates:true,data:[{id:randomUUID(),ownerId,turnId,locationId:plan.locationId,title:plan.label+' '+(nights+1)+' ngày '+nights+' đêm',
        checkIn:new Date(plan.checkIn),checkOut:new Date(plan.checkOut),plan:json(plan)}]})
      return view(await tx.savedTrip.findUniqueOrThrow({where:key}))
    })
  }
  async list(ownerId:string){
    const rows=await this.db.savedTrip.findMany({where:{ownerId},orderBy:[{checkIn:'desc'},{createdAt:'desc'}],take:50})
    return {items:rows.map(row=>{
      const plan=planOf(row),places=stops(plan)
      return {id:row.id,title:row.title,version:row.version,label:plan.label,checkIn:plan.checkIn,checkOut:plan.checkOut,guests:plan.guests,places:places.length,
        coverImageId:places.find(p=>p.place.images.length)?.place.images[0].id??null}
    })}
  }
  /** The saved plan with today's forecast. The forecast is not stored. */
  async read(ownerId:string,id:string){
    const row=await this.own(this.db,ownerId,id),plan=planOf(row)
    if(row.checkOut.getTime()<Date.now()-DAY)return view(row)
    const forecast=await this.weather.get({locationId:plan.locationId,checkIn:plan.checkIn,checkOut:plan.checkOut})
    const rain=new Map(forecast.days.map(d=>[d.date,d.rainProbabilityPct]))
    const sights=await this.db.attraction.findMany({where:{id:{in:stops(plan).map(p=>p.place.id)}},select:{id:true,outdoor:true}}),outdoor=new Map(sights.map(a=>[a.id,a.outdoor]))
    const days=plan.days.map(day=>{
      const wet=(rain.get(day.date)??0)>=rainy
      return {...day,rainProbabilityPct:rain.get(day.date)??null,items:day.items.map(item=>{
        const open=item.place&&outdoor.get(item.place.id),notes=item.notes.filter(n=>n!=='RAIN'),reasons=item.reasons.filter(r=>r!=='INDOOR_RAIN')
        if(wet&&open===true)notes.unshift('RAIN')
        if(wet&&open===false)reasons.push('INDOOR_RAIN')
        return {...item,notes,reasons}
      })}
    })
    const warnings=[...plan.warnings.filter(w=>w!=='WEATHER_LIMITED'),...(forecast.status==='COVERED'?[]:['WEATHER_LIMITED'])]
    return view(row,{...plan,days,warnings,weather:{source:forecast.source,status:forecast.status}})
  }
  /** Places of the same city that are not in the trip yet. A restaurant can come back on another day. */
  async places(ownerId:string,id:string){
    const row=await this.own(this.db,ownerId,id),used=new Set(stops(planOf(row)).filter(s=>s.kind==='ATTRACTION').map(s=>s.place.id))
    const {sights,food}=await placesIn(this.db,{locationId:row.locationId,active:true})
    const left=sights.filter(s=>!used.has(s.id)).sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id))
    return {items:[...left.map(({outdoor:_o,visitMinutes:_v,priority:_p,...place})=>({kind:'ATTRACTION',place:place as Place})),...food.map(place=>({kind:'MEAL',place}))]}
  }
  /** The guest sends only the order. Times, costs and warnings are worked out again here. */
  async edit(ownerId:string,id:string,{expectedVersion,title,days:order}:TripEdit){
    const now=planOf(await this.own(this.db,ownerId,id))
    const forecast=await this.weather.get({locationId:now.locationId,checkIn:now.checkIn,checkOut:now.checkOut})
    return transaction(this.db,async tx=>{
      await tx.$queryRaw`SELECT id FROM saved_trip WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`
      const row=await this.own(tx,ownerId,id),plan=planOf(row)
      if(row.version!==expectedVersion)fail(409,'VERSION_STALE')
      if(order.length!==plan.days.length||order.some(day=>new Set(day).size!==day.length))fail(400,'INVALID_INPUT','days')
      const {sights,food}=await placesIn(tx,{locationId:row.locationId,active:true}),known=new Map<string,Stop>()
      // A place that left the catalog stays in a trip that already has it.
      for(const {kind,place} of stops(plan))known.set(place.id,{kind:kind as Stop['kind'],place,minutes:60,outdoor:false})
      for(const {outdoor,visitMinutes,priority:_p,...place} of sights)known.set(place.id,{kind:'ATTRACTION',place,minutes:visitMinutes,outdoor})
      for(const place of food)known.set(place.id,{kind:'MEAL',place,minutes:60,outdoor:false})
      const wanted=order.map(day=>day.map(x=>known.get(x)??fail(400,'INVALID_INPUT','days'))),visits=wanted.flat().filter(s=>s.kind==='ATTRACTION')
      if(new Set(visits.map(s=>s.place.id)).size!==visits.length)fail(400,'INVALID_INPUT','days')
      const stay=plan.lodging&&await tx.hotel.findUnique({where:{id:plan.lodging.room.hotelId}}),time=(d:Date)=>minutes(d.toISOString().slice(11,16))
      const days=arrange(plan.days.map(d=>d.date),wanted,stay?{latitude:stay.latitude,longitude:stay.longitude,checkIn:time(stay.checkInTime),checkOut:time(stay.checkOutTime)}:null,
        plan.pace,plan.interests,new Map(forecast.days.map(d=>[d.date,d.rainProbabilityPct])),new Map(stops(plan).map(s=>[s.place.id,s.reasons])))
      if(!days)return fail(422,'OUT_OF_SCOPE','days')
      const next:Plan={...plan,days,...totals(days,plan.guests,plan.costs.lodgingVnd,plan.costs.budgetTotalVnd,forecast.status==='COVERED'),weather:{source:forecast.source,status:forecast.status}}
      return view(await tx.savedTrip.update({where:{id},data:{title,plan:json(next),version:{increment:1},updatedAt:await clock(tx)}}))
    })
  }
  async remove(ownerId:string,id:string){
    const {count}=await this.db.savedTrip.deleteMany({where:{id,ownerId}})
    if(!count)missing()
    return {ok:true}
  }
  /** A calendar app cannot sign in, so it gets a random address that works for ten minutes. A new one replaces the old one. */
  async link(ownerId:string,id:string){
    const key=randomBytes(32).toString('base64url'),expiresAt=new Date(Date.now()+linkMinutes*60000)
    const {count}=await this.db.savedTrip.updateMany({where:{id,ownerId},data:{calendarHash:hash(key),calendarExpiresAt:expiresAt}})
    if(!count)missing()
    return {path:'/api/v1/trips/calendar/'+key,expiresAt:expiresAt.toISOString()}
  }
  async calendar(key:string){
    const row=/^[\w-]{43}$/.test(key)?await this.db.savedTrip.findFirst({where:{calendarHash:hash(key),calendarExpiresAt:{gt:new Date()}}}):null
    return row?tripCalendar(row,planOf(row)):missing()
  }
}
