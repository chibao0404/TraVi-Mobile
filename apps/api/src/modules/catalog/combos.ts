import type {Prisma} from '@prisma/client'
import type {FlashPrice} from '../flash-sales/flash-sale.rules.js'
import {rank} from './ranking.js'

type Tx=Prisma.TransactionClient
type Card=Awaited<ReturnType<typeof rank>>[number]
type Criteria=Parameters<typeof rank>[1]
type Night=Card['price']['nights'][number]
export type Pick={roomId:string,quantity:number}
/** What a quote and a booking keep about each room type of a combo. nights is the price of one room.
 * percentOff is set only on the room type that uses the order's Flash Sale. */
export type Line={roomId:string,name:string,quantity:number,capacity:number,guests:number,totalVnd:number,version:number,nights:Night[],
  percentOff?:number,originalTotalVnd?:number}
export const maxRooms=8,maxTypes=3,minGuests=3
const limit=6

/** Everyone gets a bed: one guest per room first, then the rest in turn. Returns guests per room type. */
export function seat(guests:number,rooms:{capacity:number,quantity:number}[]){
  const each=rooms.map(()=>0)
  for(let left=guests;left>0;){
    const before=left
    rooms.forEach((r,i)=>{const n=Math.min(left,r.quantity,r.capacity*r.quantity-each[i]);each[i]+=n;left-=n})
    if(before===left)return null
  }
  return each
}
/** Every useful way to fit the guests in 2 to 8 rooms. A combo that still fits after dropping a room is not useful.
 * With a room count from the guest, every way to fill exactly that many rooms, with at least one guest in each. */
export function mixes(guests:number,types:{capacity:number,stock:number}[],exact?:number){
  const out:number[][]=[],pick=types.map(()=>0),most=exact??maxRooms
  const walk=(i:number,rooms:number,beds:number)=>{
    if(exact?rooms===exact:beds>=guests){
      if(exact?beds>=guests:rooms>1&&pick.every((n,k)=>!n||beds-types[k].capacity<guests))out.push([...pick])
      return
    }
    if(i===types.length||rooms===most)return
    const used=pick.filter(Boolean).length
    for(let n=0;n<=Math.min(types[i].stock,most-rooms);n++){
      if(n&&used===maxTypes)break
      pick[i]=n
      walk(i+1,rooms+n,beds+n*types[i].capacity)
    }
    pick[i]=0
  }
  if(!exact||exact>1&&exact<=Math.min(guests,maxRooms))walk(0,0,0)
  return out
}
export function nightsOf(rooms:{quantity:number,nights:Night[]}[]):Night[]{
  const add=(i:number,key:'baseVnd'|'taxVnd'|'feeVnd'|'totalVnd')=>rooms.reduce((sum,r)=>sum+r.quantity*r.nights[i][key],0)
  return rooms[0].nights.map((n,i)=>({date:n.date,baseVnd:add(i,'baseVnd'),taxVnd:add(i,'taxVnd'),feeVnd:add(i,'feeVnd'),totalVnd:add(i,'totalVnd'),rateVersion:n.rateVersion}))
}
/** card has the normal price. sale has the reduced one and how many places the running Flash Sale still has. */
type Offer={card:Card,stock:number,sale?:{card:Card,places:number}}
/** Rooms that keep every condition of the search except the number of guests, with how many are free every night. */
async function supply(tx:Tx,c:Criteria,ownerId?:string|null):Promise<Offer[]>{
  const any={...c,guests:1,budgetTotalVnd:null},cards=await rank(tx,any,null,false)
  const reduced=(await rank(tx,any,ownerId)).filter(x=>x.price.flashSale)
  const sales=reduced.length?await tx.flashSale.findMany({where:{id:{in:reduced.map(x=>x.price.flashSale!.id)}},select:{id:true,quota:true,claimed:true}}):[]
  const days=await tx.inventoryDay.findMany({where:{roomId:{in:cards.map(x=>x.room.id)},date:{gte:new Date(c.checkIn),lt:new Date(c.checkOut)}}})
  const stock=new Map<string,number>()
  for(const d of days)stock.set(d.roomId,Math.min(stock.get(d.roomId)??Infinity,d.capacity-d.held-d.confirmed))
  return cards.map(card=>{
    const cheap=reduced.find(x=>x.room.id===card.room.id),sale=sales.find(s=>s.id===cheap?.price.flashSale?.id)
    return {card,stock:stock.get(card.room.id)??0,...(cheap&&sale?{sale:{card:cheap,places:sale.quota-sale.claimed}}:{})}
  })
}
const group=(x:Card)=>[x.room.hotelId,x.room.policy.id,x.room.policy.version].join()
/** Prices one order. Each reduced room takes one place of the sale. An order can use one sale, so the one that saves most is taken. */
function order(c:Criteria,used:{offer:Offer,quantity:number}[]){
  const guests=seat(c.guests,used.map(x=>({capacity:x.offer.card.room.capacity,quantity:x.quantity})))
  if(!guests)return null
  const saved=used.map(({offer:{card,sale},quantity})=>sale&&sale.places>=quantity?quantity*(card.price.totalVnd-sale.card.price.totalVnd):0)
  const best=Math.max(...saved),on=best>0?saved.indexOf(best):-1
  const lines=used.map(({offer:{card,sale},quantity},i):Line=>{
    const {price}=i===on?sale!.card:card
    return {roomId:card.room.id,name:card.room.name,quantity,capacity:card.room.capacity,guests:guests[i],totalVnd:quantity*price.totalVnd,version:card.room.version,nights:price.nights,
      ...(i===on?{percentOff:price.flashSale!.percentOff,originalTotalVnd:quantity*card.price.totalVnd}:{})}
  })
  const totalVnd=lines.reduce((n,l)=>n+l.totalVnd,0)
  if(c.budgetTotalVnd!==null&&totalVnd>c.budgetTotalVnd)return null
  // The view is about the whole order, so its nights and total can be shown next to what the guest pays.
  const before=nightsOf(used.map(x=>({quantity:x.quantity,nights:x.offer.card.price.nights}))),sale=on<0?undefined:used[on].offer.sale!.card.price.flashSale!
  const flash:FlashPrice|undefined=sale&&{...sale,originalTotalVnd:before.reduce((n,d)=>n+d.totalVnd,0),
    nights:sale.nights.map(({date})=>({date,originalTotalVnd:before.find(d=>d.date===date)!.totalVnd}))}
  return {cards:used.map(x=>x.offer.card),lines,totalVnd,flash,roomCount:lines.reduce((n,l)=>n+l.quantity,0)}
}
type Order=NonNullable<ReturnType<typeof order>>
const matched=(x:Order)=>x.cards[0].matched.filter(k=>x.cards.every(u=>u.matched.includes(k)))
function view(x:Order,guests:number){
  return {hotelName:x.cards[0].hotelName,distanceToCenterKm:x.cards[0].distanceToCenterKm,...(x.cards[0].near?{near:x.cards[0].near}:{}),roomCount:x.roomCount,guests,totalVnd:x.totalVnd,matched:matched(x),
    ...(x.flash?{flashSale:x.flash}:{}),
    rooms:x.cards.map((card,i)=>{const {quantity,guests,totalVnd,percentOff,originalTotalVnd}=x.lines[i]
      return {room:card.room,quantity,guests,totalVnd,...(percentOff?{percentOff,originalTotalVnd}:{})}})}
}
/** All rooms share one hotel and one cancellation policy, so they can be one order. */
async function orders(tx:Tx,c:Criteria,ownerId?:string|null,hotelId?:string){
  if(c.rooms===1||!c.rooms&&c.guests<minGuests)return []
  const hotels=new Map<string,Offer[]>()
  for(const x of (await supply(tx,c,ownerId)).filter(x=>!hotelId||x.card.room.hotelId===hotelId))hotels.set(group(x.card),[...hotels.get(group(x.card))??[],x])
  const found=[...hotels.values()].flatMap(types=>{
    const all=mixes(c.guests,types.map(x=>({capacity:x.card.room.capacity,stock:x.stock})),c.rooms)
      .flatMap(mix=>order(c,types.flatMap((offer,i)=>mix[i]?[{offer,quantity:mix[i]}]:[]))??[])
      .sort((a,b)=>a.totalVnd-b.totalVnd||a.roomCount-b.roomCount)
    // Per hotel: the cheapest way, and the one with the fewest rooms when that is different.
    const fewest=all.length?all.reduce((a,b)=>b.roomCount<a.roomCount?b:a):undefined
    return [...new Set([all[0],fewest])].flatMap(x=>x?[x]:[])
  })
  const far=(x:Order)=>(x.cards[0].near?x.cards[0].near.distanceKm:x.cards[0].distanceToCenterKm)??9999
  return found.sort((a,b)=>(c.sort==='DISTANCE_ASC'?far(a)-far(b):c.sort==='PRICE_ASC'?0:matched(b).length-matched(a).length||(c.near?far(a)-far(b):0))||
    a.totalVnd-b.totalVnd||a.roomCount-b.roomCount||a.lines[0].roomId.localeCompare(b.lines[0].roomId))
}
/** Suggested combos for the search page. */
export const combos=async(tx:Tx,c:Criteria,ownerId?:string|null)=>(await orders(tx,c,ownerId)).slice(0,limit).map(x=>view(x,c.guests))
/** Ways to house the group in one hotel, for its page. */
export const hotelCombos=async(tx:Tx,c:Criteria,hotelId:string,ownerId?:string|null)=>(await orders(tx,c,ownerId,hotelId)).slice(0,limit).map(x=>view(x,c.guests))
/** A combo in the shape of one room card: the first room stands for it and the price is for the whole order.
 * Only facts that are the same in every room are kept. One card per hotel and policy. */
export type ComboCard=Card&{combo?:ReturnType<typeof view>}
export async function comboCards(tx:Tx,c:Criteria,ownerId?:string|null):Promise<ComboCard[]>{
  const seen=new Set<string>()
  return (await orders(tx,c,ownerId)).filter(x=>!seen.has(group(x.cards[0]))&&!!seen.add(group(x.cards[0]))).map(x=>{
    const [first]=x.cards,all=<T,>(pick:(card:Card)=>T[])=>pick(first).filter(k=>x.cards.every(u=>pick(u).includes(k)))
    const attributes=first.room.attributes.filter(a=>x.cards.every(u=>u.room.attributes.some(b=>b.attribute===a.attribute&&b.value===a.value&&b.provenance===a.provenance)))
    return {...first,room:{...first.room,attributes},matched:matched(x),unmatched:all(u=>u.unmatched),unknown:all(u=>u.unknown),
      price:{currency:first.price.currency,includesTaxAndFees:first.price.includesTaxAndFees,pricedAt:first.price.pricedAt,nights:nightsOf(x.lines),totalVnd:x.totalVnd,
        ...(x.flash?{flashSale:x.flash}:{})},combo:view(x,c.guests)}
  })
}
/** The exact rooms a guest asked for, priced now. Null when they cannot be one order any more. */
export async function priceCombo(tx:Tx,c:Criteria,rooms:Pick[],ownerId?:string|null){
  const free=await supply(tx,c,ownerId),used=rooms.flatMap(r=>{const offer=free.find(f=>f.card.room.id===r.roomId);return offer&&offer.stock>=r.quantity?[{offer,quantity:r.quantity}]:[]})
  const count=rooms.reduce((n,r)=>n+r.quantity,0)
  if(used.length!==rooms.length||count<2||count>Math.min(maxRooms,c.guests)||c.rooms&&count!==c.rooms||new Set(used.map(x=>group(x.offer.card))).size!==1)return null
  const x=order(c,used)
  return x&&{lines:x.lines,totalVnd:x.totalVnd,flash:x.flash,room:x.cards[0].room,nights:nightsOf(x.lines)}
}
export const linesView=(lines:unknown)=>(lines as Line[]).map(({roomId,name,quantity,capacity,guests,totalVnd,percentOff,originalTotalVnd})=>
  ({roomId,name,quantity,capacity,guests,totalVnd,...(percentOff?{percentOff,originalTotalVnd}:{})}))
/** How many places of the order's Flash Sale it takes. A single room takes one. */
export const salePlaces=(lines:unknown)=>(lines as Line[]|null)?.find(l=>l.percentOff)?.quantity??1
