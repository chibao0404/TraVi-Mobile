import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {readOnly} from '../../core/transaction.js'
import {money} from '../../core/money.js'
import {include,room} from '../catalog/catalog.view.js'
import {guestTaste,share} from './guest-taste.js'
import {nightlyPrices,type Tx,weeklyActivity} from './home.queries.js'

type Reason='LOCATION'|'PREFERENCE'|'BUDGET'|'SAVED'
const listSize=8,perCity=5
const add=(map:Map<string,number>,key:string|undefined,n:number)=>{if(key)map.set(key,(map.get(key)??0)+n)}
export async function homeFeed(tx:Tx,ownerId:string){
  const [rows,prices,activity]=[
    await tx.roomType.findMany({where:{active:true},include:{...include,hotel:{include:{location:true}}}}),
    await nightlyPrices(tx),await weeklyActivity(tx)]
  const nightly=new Map(prices.map(p=>[p.roomId,money(p.nightly)]))
  const weekly=new Map(activity.map(a=>[a.hotelId,a]))
  const heat=(id:string)=>(weekly.get(id)?.bookings??0)*3+(weekly.get(id)?.saves??0)
  const byHeat=(a:string,b:string)=>heat(b)-heat(a)

  const {cities,wants,budget,guests,saved,booked}=await guestTaste(tx,ownerId)
  const personalized=cities.size>0

  const cards=rows.filter(r=>nightly.has(r.id)&&r.roomImage.length).map(r=>{
    const price=nightly.get(r.id)!,reasons:Reason[]=[]
    const matched=r.roomAttribute.filter(a=>a.value===true&&wants.has(a.attribute)).map(a=>a.attribute)
      .sort((a,b)=>wants.get(b)!-wants.get(a)!||a.localeCompare(b))
    const near=share(cities,r.hotel.locationId)
    let score=4*near+2*matched.reduce((n,k)=>n+share(wants,k),0)/Math.max(1,wants.size)
    if(near)reasons.push('LOCATION')
    if(matched.length)reasons.push('PREFERENCE')
    if(budget!==undefined){
      if(price<=budget){score+=1.5;reasons.push('BUDGET')}
      else score-=Math.min(2,price/budget-1)
    }
    if(guests&&r.capacity<guests)score-=3
    if(saved.has(r.hotelId)){score+=1;reasons.push('SAVED')}
    // Already has a live booking here, so prefer somewhere new.
    if(booked.has(r.hotelId))score-=2
    return {row:r,score,price,matched,reasons}
  })
  type Card=typeof cards[number]
  const pick=(sorted:Card[],cap:number)=>{
    const hotels=new Set<string>(),count=new Map<string,number>(),out:Card[]=[]
    for(const x of sorted){
      const city=x.row.hotel.locationId
      if(out.length===listSize)break
      if(hotels.has(x.row.hotelId)||(count.get(city)??0)>=cap)continue
      hotels.add(x.row.hotelId);add(count,city,1);out.push(x)
    }
    return out
  }
  const view=(x:Card,own:boolean)=>{
    const {hotel,...row}=x.row
    return {room:room({...row,hotel}),hotelName:hotel.name,location:{id:hotel.location.id,label:hotel.location.label},nightlyFromVnd:x.price,
      reasons:own?x.reasons:[],matched:own?x.matched:[],
      weeklyBookings:own?0:weekly.get(hotel.id)?.bookings??0,weeklySaves:own?0:weekly.get(hotel.id)?.saves??0}
  }
  const tie=(a:Card,b:Card)=>byHeat(a.row.hotelId,b.row.hotelId)||a.price-b.price||a.row.id.localeCompare(b.row.id)
  return {personalized,
    recommended:pick([...cards].sort((a,b)=>b.score-a.score||tie(a,b)),personalized?perCity:1).map(x=>view(x,true)),
    // Only hotels people really booked or saved this week. A quiet week gives a shorter list.
    hot:pick(cards.filter(x=>heat(x.row.hotelId)>0).sort(tie),listSize).map(x=>view(x,false))}
}

@Injectable()
export class HomeService{
  constructor(private readonly db:PrismaClient){}
  feed(ownerId:string){return readOnly(this.db,tx=>homeFeed(tx,ownerId))}
}
