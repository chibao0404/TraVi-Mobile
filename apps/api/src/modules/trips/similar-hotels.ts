import {distance,type Point} from '../catalog/geo.js'
import type {rank} from '../catalog/ranking.js'

type Card=Awaited<ReturnType<typeof rank>>[number]
export type Alternative={card:Card,priceDiffVnd:number,distanceKm:number|null}
/** Up to three other hotels close to the current one in price, place and amenities, with one room each.
 * The rooms given here already match the guest's search and are free for the whole stay. */
export function similarHotels(items:Card[],current:Card,spots:ReadonlyMap<string,Point>,limit=3):Alternative[]{
  const here=spots.get(current.room.hotelId)??null,has=(c:Card)=>new Set(c.room.attributes.filter(a=>a.value===true).map(a=>a.attribute)),wanted=has(current)
  const rated=items.filter(c=>c.room.hotelId!==current.room.hotelId).map(card=>{
    const spot=spots.get(card.room.hotelId),distanceKm=spot?distance(here,spot):null,own=has(card)
    const lacks=[...wanted].filter(a=>!own.has(a)).length
    // A price twice as high weighs about as much as 14 km. An unknown position counts as 5 km.
    const score=Math.abs(Math.log(card.price.totalVnd/current.price.totalVnd))*2+(distanceKm??5)*.1+lacks*.1+Math.abs(card.room.capacity-current.room.capacity)*.1
    return {score,card,priceDiffVnd:card.price.totalVnd-current.price.totalVnd,distanceKm}
  }).sort((a,b)=>a.score-b.score||a.card.room.id.localeCompare(b.card.room.id))
  const seen=new Set<string>()
  return rated.filter(x=>!seen.has(x.card.room.hotelId)&&!!seen.add(x.card.room.hotelId)).slice(0,limit).map(({score:_,...x})=>x)
}
