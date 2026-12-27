import {Injectable} from '@nestjs/common'
import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {fail} from '../../core/http.js'
import {readOnly} from '../../core/transaction.js'
import {money} from '../../core/money.js'
import {include,room} from '../catalog/catalog.view.js'
import {aboutHotels} from '../assistant/chat/highlights.js'
import {guestTaste,share} from './guest-taste.js'
import {nightlyPrices,type Tx,weeklyActivity} from './home.queries.js'

type Reason='LOCATION'|'PREFERENCE'|'BUDGET'|'SAVED'
type Entry={roomId:string,reasons:Reason[],matched:string[]}
export type Order={ownerId:string,entries:Entry[],expires:number}
const listSize=8,perCity=5,keep=30*60000,mostOrders=500
const add=(map:Map<string,number>,key:string|undefined,n:number)=>{if(key)map.set(key,(map.get(key)??0)+n)}
/** Loads the cards of one page. Price and stock are read again, so a room that sold out meanwhile is left out. */
async function cardsOf(tx:Tx,entries:Entry[]){
  const ids=entries.map(e=>e.roomId)
  if(!ids.length)return new Map<string,ReturnType<typeof view>>()
  const rows=await tx.roomType.findMany({where:{id:{in:ids},active:true},include:{...include,hotel:{include:{location:true}}}})
  const prices=new Map((await nightlyPrices(tx,ids)).map(p=>[p.roomId,money(p.nightly)]))
  const about=await aboutHotels(tx,[...new Set(rows.map(r=>r.hotelId))])
  const view=({hotel,...row}:typeof rows[number],nightlyFromVnd:number)=>({room:room({...row,hotel}),hotelName:hotel.name,location:{id:hotel.location.id,label:hotel.location.label},
    nightlyFromVnd,cover:about.get(hotel.id)?.cover??null,highlights:about.get(hotel.id)?.highlights??[]})
  return new Map(rows.filter(r=>prices.has(r.id)).map(r=>[r.id,view(r,prices.get(r.id)!)]))
}
const suggested=async(tx:Tx,entries:Entry[])=>{
  const cards=await cardsOf(tx,entries)
  return entries.flatMap(({roomId,reasons,matched})=>{const card=cards.get(roomId);return card?[{...card,reasons,matched,weeklyBookings:0,weeklySaves:0}]:[]})
}
/** The first page, with the whole ranking for the pages after it. */
export async function homeFeed(tx:Tx,ownerId:string){
  const [rows,prices,activity]=[
    await tx.roomType.findMany({where:{active:true,roomImage:{some:{active:true}}},select:{id:true,hotelId:true,capacity:true,hotel:{select:{locationId:true}},roomAttribute:{where:{value:true},select:{attribute:true}}}}),
    await nightlyPrices(tx),await weeklyActivity(tx)]
  const nightly=new Map(prices.map(p=>[p.roomId,money(p.nightly)]))
  const weekly=new Map(activity.map(a=>[a.hotelId,a]))
  const heat=(id:string)=>(weekly.get(id)?.bookings??0)*3+(weekly.get(id)?.saves??0)
  const byHeat=(a:string,b:string)=>heat(b)-heat(a)

  const {cities,wants,budget,guests,saved,booked}=await guestTaste(tx,ownerId)
  const personalized=cities.size>0||wants.size>0

  const cards=rows.filter(r=>nightly.has(r.id)).map(r=>{
    const price=nightly.get(r.id)!,reasons:Reason[]=[]
    const matched=r.roomAttribute.filter(a=>wants.has(a.attribute)).map(a=>a.attribute)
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
  // One room per hotel, the best one. Every block of eight mixes cities, so a long scroll never stays in one place.
  const blocks=(sorted:Card[],cap:number)=>{
    const seen=new Set<string>(),out:Card[]=[]
    let rest=sorted.filter(x=>!seen.has(x.row.hotelId)&&!!seen.add(x.row.hotelId))
    while(rest.length){
      const count=new Map<string,number>(),later:Card[]=[]
      let taken=0
      for(const x of rest){
        const city=x.row.hotel.locationId
        if(taken===listSize||(count.get(city)??0)>=cap){later.push(x);continue}
        add(count,city,1);out.push(x);taken++
      }
      rest=later
    }
    return out
  }
  const tie=(a:Card,b:Card)=>byHeat(a.row.hotelId,b.row.hotelId)||a.price-b.price||a.row.id.localeCompare(b.row.id)
  const entries:Entry[]=blocks([...cards].sort((a,b)=>b.score-a.score||tie(a,b)),cities.size?perCity:1).map(({row,reasons,matched})=>({roomId:row.id,reasons,matched}))
  // Only hotels people really booked or saved this week. A quiet week gives a shorter list.
  const hot=blocks(cards.filter(x=>heat(x.row.hotelId)>0).sort(tie),listSize).slice(0,listSize),shown=await cardsOf(tx,hot.map(({row})=>({roomId:row.id,reasons:[],matched:[]})))
  return {entries,feed:{personalized,recommended:await suggested(tx,entries.slice(0,listSize)),
    hot:hot.flatMap(({row:{id,hotelId}})=>{const card=shown.get(id);return card?[{...card,reasons:[],matched:[],weeklyBookings:weekly.get(hotelId)?.bookings??0,weeklySaves:weekly.get(hotelId)?.saves??0}]:[]})}}
}

@Injectable()
export class HomeService{
  constructor(private readonly db:PrismaClient){}
  // Single server process, like the search pages. A restart ends the cursors and the app starts over.
  private orders=new Map<string,Order>()
  private cursor=(id:string,offset:number)=>offset<this.orders.get(id)!.entries.length?id+'.'+offset:null
  async feed(ownerId:string){
    const {entries,feed}=await readOnly(this.db,tx=>homeFeed(tx,ownerId)),now=Date.now(),id=randomUUID()
    for(const [key,order] of this.orders)if(order.expires<=now||this.orders.size>=mostOrders)this.orders.delete(key)
    this.orders.set(id,{ownerId,entries,expires:now+keep})
    return {...feed,nextCursor:this.cursor(id,listSize)}
  }
  /** The next hotels of the ranking made for this guest. Asking twice for the same page is safe. */
  async more(ownerId:string,cursor:unknown){
    const [,id,from]=(typeof cursor==='string'?cursor:'').match(/^([0-9a-f-]{36})\.(\d{1,5})$/)??fail(400,'INVALID_INPUT')
    const order=this.orders.get(id),offset=+from
    if(!order||order.ownerId!==ownerId||order.expires<=Date.now())return fail(409,'RESULT_SET_EXPIRED')
    const items=await readOnly(this.db,tx=>suggested(tx,order.entries.slice(offset,offset+listSize)))
    return {items,nextCursor:this.cursor(id,offset+listSize)}
  }
}
