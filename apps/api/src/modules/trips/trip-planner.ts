import type {Prisma} from '@prisma/client'
import {fail} from '../../core/http.js'
import {money} from '../../core/money.js'
import {rank} from '../catalog/ranking.js'
import {imageUrl} from '../images/image-url.js'
import {WeatherService} from '../weather/weather.service.js'
import {minutes,type Place,schedule,type Sight,type TripDay,type TripRequest} from './scheduler.js'

/** How many costly places may be replaced to stay inside the budget. */
const maxSwaps=12
type Card=Awaited<ReturnType<typeof rank>>[number]
/** Builds one trip from verified places and the rooms it is given. Shared by the API and the assistant. */
export async function planTrip(tx:Prisma.TransactionClient,q:TripRequest,label:string,forecast:Awaited<ReturnType<WeatherService['get']>>,rooms:Card[],wanted:ReadonlySet<string>=new Set()){
  const rain=new Map(forecast.days.map(d=>[d.date,d.rainProbabilityPct]))
  const {sights,food,drinks,meatless}=await placesIn(tx,{locationId:q.locationId,active:true,id:{notIn:q.excludeIds}})
  // A guest who asked for a vegetarian place eats vegetarian at every meal. Nobody else is sent to one unasked.
  const diet=[...meatless].some(id=>wanted.has(id)),meals=food.filter(p=>drinks.has(p.id)||wanted.has(p.id)||meatless.has(p.id)===diet)
  // No verified places here yet, so refuse instead of returning an empty trip.
  if(!sights.length&&!await tx.attraction.count({where:{locationId:q.locationId,active:true}}))fail(422,'OUT_OF_SCOPE','locationId')
  const cost=(c:Card)=>c.price.totalVnd,budget=q.budgetTotalVnd
  const cards=rooms.filter(c=>!q.excludeIds.includes(c.room.hotelId)).sort((a,b)=>cost(a)-cost(b))
  let chosen=q.roomId?cards.find(c=>c.room.id===q.roomId):
    // Leave about 40% of the budget for food and tickets. Without a budget take a middle price.
    budget===null?cards[Math.floor((cards.length-1)/2)]:cards.filter(c=>cost(c)<=budget*.6).at(-1)??cards[0]
  if(q.roomId&&!chosen)fail(409,'AVAILABILITY_CHANGED')
  const plan=async(card:Card|undefined,skip:ReadonlySet<string>=new Set())=>{
    const stay=card&&await tx.hotel.findUniqueOrThrow({where:{id:card.room.hotelId}}),open=<T extends Place>(list:T[])=>list.filter(p=>!skip.has(p.id))
    return schedule(q,open(sights),open(meals),stay?{latitude:stay.latitude,longitude:stay.longitude,checkIn:minutes(time(stay.checkInTime)),checkOut:minutes(time(stay.checkOutTime))}:null,rain,wanted,drinks)
  }
  let days=await plan(chosen)
  if(budget!==null&&chosen){
    // The whole trip must fit at the high end of every price: first a cheaper room, then fewer costly places the guest did not ask for.
    const most=(list:TripDay[])=>totals(list,q.guests,null,null,true).costs.extraMaxVnd,over=()=>cost(chosen!)+most(days)>budget
    if(over()&&!q.roomId){
      const room=cards.filter(c=>cost(c)<=budget-most(days)).at(-1)??cards[0]
      if(room.room.id!==chosen.room.id){chosen=room;days=await plan(room)}
    }
    const skip=new Set<string>()
    for(let n=0;n<maxSwaps&&cost(chosen)<budget&&over();n++){
      const dear=days.flatMap(d=>d.items).flatMap(i=>i.place??[]).filter(p=>!wanted.has(p.id)&&!skip.has(p.id)&&(p.priceMaxVnd??0)>0).sort((a,b)=>b.priceMaxVnd!-a.priceMaxVnd!||a.id.localeCompare(b.id))[0]
      if(!dear)break
      skip.add(dear.id)
      const next=await plan(chosen,skip)
      // A day without a single place, or a plan that costs more, is not a better plan.
      if(most(next)>=most(days)||next.some((d,i)=>!d.items.some(x=>x.place)&&days[i].items.some(x=>x.place)))continue
      days=next
    }
  }
  for(const item of days.flatMap(d=>d.items))item.bookable=item.kind==='CHECK_IN'
  const lodgingVnd=chosen?cost(chosen):null
  return {locationId:q.locationId,label,checkIn:q.checkIn,checkOut:q.checkOut,guests:q.guests,pace:q.pace,interests:q.interests,lodging:chosen??null,days,
    ...totals(days,q.guests,lodgingVnd,budget,forecast.status==='COVERED'),weather:{source:forecast.source,status:forecast.status}}
}
export type Plan=Awaited<ReturnType<typeof planTrip>>
/** Costs and warnings of a list of days. Also used after a guest changes the order. */
export function totals(days:TripDay[],guests:number,lodgingVnd:number|null,budget:number|null,forecast:boolean){
  const visits=days.flatMap(d=>d.items),paid=visits.flatMap(i=>i.place??[]),meals=visits.filter(i=>i.kind==='MEAL').flatMap(i=>i.place??[])
  const sum=(key:'priceMinVnd'|'priceMaxVnd',list=paid)=>list.reduce((n,p)=>n+(p[key]??0)*guests,0)
  const extraMinVnd=sum('priceMinVnd'),extraMaxVnd=sum('priceMaxVnd'),warnings:string[]=[]
  if(lodgingVnd===null)warnings.push('NO_ROOM')
  if(budget!==null){
    if((lodgingVnd??0)+extraMinVnd>budget)warnings.push('BUDGET_EXCEEDED')
    else if((lodgingVnd??0)+extraMaxVnd>budget)warnings.push('BUDGET_TIGHT')
  }
  if(!forecast)warnings.push('WEATHER_LIMITED')
  if(days.some(d=>!d.items.some(i=>i.kind==='ATTRACTION')))warnings.push('FEW_PLACES')
  return {costs:{lodgingVnd,extraMinVnd,extraMaxVnd,foodMinVnd:sum('priceMinVnd',meals),foodMaxVnd:sum('priceMaxVnd',meals),unknownPrices:paid.filter(p=>p.priceMinVnd===null).length,budgetTotalVnd:budget},warnings}
}
const time=(d:Date)=>d.toISOString().slice(11,16)
const photos=(list:{id:string,alt:string,version:number}[])=>list.slice(0,5).map(({id,alt,version})=>({id,alt,url:imageUrl(id,version)}))
/** Attractions and restaurants from the catalog in the shape the scheduler reads. */
export async function placesIn(tx:Prisma.TransactionClient,where:{locationId:string,active:true,id?:{notIn:string[]}}){
  const image={where:{active:true},orderBy:{id:'asc'}} as const
  const rows=await tx.attraction.findMany({where,include:{attractionImage:image},orderBy:{id:'asc'}})
  const tables=await tx.restaurant.findMany({where,include:{restaurantImage:image},orderBy:{id:'asc'}})
  const sights:Sight[]=rows.map(a=>({id:a.id,name:a.name,address:a.address,description:a.description,tags:a.tags,latitude:a.latitude,longitude:a.longitude,
    openRanges:a.openRanges as string[][]|null,priceMinVnd:a.ticketMinVnd===null?null:money(a.ticketMinVnd),priceMaxVnd:a.ticketMaxVnd===null?null:money(a.ticketMaxVnd),
    checkedOn:a.checkedOn.toISOString().slice(0,10),sources:a.sources,images:photos(a.attractionImage),outdoor:a.outdoor,visitMinutes:a.visitMinutes,priority:a.priority}))
  const food:Place[]=tables.map(r=>({id:r.id,name:r.name,address:r.address,description:r.description,tags:[],latitude:r.latitude,longitude:r.longitude,
    openRanges:[[time(r.openTime),time(r.closeTime)]],priceMinVnd:r.priceMinVnd===null?null:money(r.priceMinVnd),priceMaxVnd:r.priceMaxVnd===null?null:money(r.priceMaxVnd),checkedOn:null,sources:[],images:photos(r.restaurantImage)}))
  return {sights,food,drinks:new Set(tables.filter(r=>r.drink).map(r=>r.id)),meatless:new Set(tables.filter(r=>r.tags.includes('VEGETARIAN')).map(r=>r.id))}
}
