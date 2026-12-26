import type {Prisma} from '@prisma/client'
import {fail} from '../../core/http.js'
import {money} from '../../core/money.js'
import {rank} from '../catalog/ranking.js'
import {imageUrl} from '../images/image-url.js'
import {WeatherService} from '../weather/weather.service.js'
import {minutes,type Place,schedule,type Sight,type TripRequest} from './scheduler.js'

type Card=Awaited<ReturnType<typeof rank>>[number]
/** Builds one trip from verified places and the rooms it is given. Shared by the API and the assistant. */
export async function planTrip(tx:Prisma.TransactionClient,q:TripRequest,label:string,forecast:Awaited<ReturnType<WeatherService['get']>>,rooms:Card[],wanted:ReadonlySet<string>=new Set()){
  const rain=new Map(forecast.days.map(d=>[d.date,d.rainProbabilityPct]))
  const image={where:{active:true},orderBy:{id:'asc'}} as const,where={locationId:q.locationId,active:true,id:{notIn:q.excludeIds}}
  const rows=await tx.attraction.findMany({where,include:{attractionImage:image},orderBy:{id:'asc'}})
  const tables=await tx.restaurant.findMany({where,include:{restaurantImage:image},orderBy:{id:'asc'}})
  // No verified places here yet, so refuse instead of returning an empty trip.
  if(!rows.length&&!await tx.attraction.count({where:{locationId:q.locationId,active:true}}))fail(422,'OUT_OF_SCOPE','locationId')
  const photos=(list:{id:string,alt:string,version:number}[])=>list.slice(0,5).map(({id,alt,version})=>({id,alt,url:imageUrl(id,version)}))
  const sights:Sight[]=rows.map(a=>({id:a.id,name:a.name,address:a.address,description:a.description,tags:a.tags,latitude:a.latitude,longitude:a.longitude,
    openRanges:a.openRanges as string[][]|null,priceMinVnd:a.ticketMinVnd===null?null:money(a.ticketMinVnd),priceMaxVnd:a.ticketMaxVnd===null?null:money(a.ticketMaxVnd),
    checkedOn:a.checkedOn.toISOString().slice(0,10),sources:a.sources,images:photos(a.attractionImage),outdoor:a.outdoor,visitMinutes:a.visitMinutes,priority:a.priority}))
  const time=(d:Date)=>d.toISOString().slice(11,16)
  const food:Place[]=tables.map(r=>({id:r.id,name:r.name,address:r.address,description:r.description,tags:[],latitude:r.latitude,longitude:r.longitude,
    openRanges:[[time(r.openTime),time(r.closeTime)]],priceMinVnd:money(r.priceMinVnd),priceMaxVnd:money(r.priceMaxVnd),checkedOn:null,sources:[],images:photos(r.restaurantImage)}))
  const cost=(c:Card)=>c.price.totalVnd,budget=q.budgetTotalVnd
  const cards=rooms.filter(c=>!q.excludeIds.includes(c.room.hotelId)).sort((a,b)=>cost(a)-cost(b))
  const chosen=q.roomId?cards.find(c=>c.room.id===q.roomId):
    // Leave about 40% of the budget for food and tickets. Without a budget take a middle price.
    budget===null?cards[Math.floor((cards.length-1)/2)]:cards.filter(c=>cost(c)<=budget*.6).at(-1)??cards[0]
  if(q.roomId&&!chosen)fail(409,'AVAILABILITY_CHANGED')
  const stay=chosen&&await tx.hotel.findUniqueOrThrow({where:{id:chosen.room.hotelId}})
  const days=schedule(q,sights,food,stay?{latitude:stay.latitude,longitude:stay.longitude,checkIn:minutes(time(stay.checkInTime)),checkOut:minutes(time(stay.checkOutTime))}:null,rain,wanted)
  for(const item of days.flatMap(d=>d.items))item.bookable=item.kind==='CHECK_IN'
  const paid=days.flatMap(d=>d.items).flatMap(i=>i.place??[]),sum=(key:'priceMinVnd'|'priceMaxVnd')=>paid.reduce((n,p)=>n+(p[key]??0)*q.guests,0)
  const lodgingVnd=chosen?cost(chosen):null,extraMinVnd=sum('priceMinVnd'),extraMaxVnd=sum('priceMaxVnd'),warnings:string[]=[]
  if(!chosen)warnings.push('NO_ROOM')
  if(budget!==null){
    if((lodgingVnd??0)+extraMinVnd>budget)warnings.push('BUDGET_EXCEEDED')
    else if((lodgingVnd??0)+extraMaxVnd>budget)warnings.push('BUDGET_TIGHT')
  }
  if(forecast.status!=='COVERED')warnings.push('WEATHER_LIMITED')
  if(days.some(d=>!d.items.some(i=>i.kind==='ATTRACTION')))warnings.push('FEW_PLACES')
  return {locationId:q.locationId,label,checkIn:q.checkIn,checkOut:q.checkOut,guests:q.guests,pace:q.pace,interests:q.interests,lodging:chosen??null,days,
    costs:{lodgingVnd,extraMinVnd,extraMaxVnd,unknownPrices:paid.filter(p=>p.priceMinVnd===null).length,budgetTotalVnd:budget},
    weather:{source:forecast.source,status:forecast.status},warnings}
}
