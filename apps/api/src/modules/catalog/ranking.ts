import {money} from '../../core/money.js'
import {discount,flashView,runningSales} from '../flash-sales/flash-sale.rules.js'
import type {Tx} from '../../core/transaction.js'
import {include,room} from './catalog.view.js'
import type {Criteria} from './criteria.js'
import {center,distance} from './geo.js'

export async function rank(tx:Tx,c:Criteria,ownerId?:string|null,withSales=true){
  const date={gte:new Date(c.checkIn),lt:new Date(c.checkOut)}
  const count=(+date.lt- +date.gte)/86400000
  const rows=await tx.roomType.findMany({where:{active:true,capacity:{gte:c.guests},hotel:{locationId:c.locationId}},
    include:{...include,hotel:{include:{location:true}},rateDay:{where:{date},orderBy:{date:'asc'}},inventoryDay:{where:{date}}}})
  const sales=await runningSales(tx,withSales?rows.map(r=>r.id):[],date.gte,date.lt,ownerId)
  const stamp=new Date().toISOString()
  const cards=rows.flatMap(r=>{
    if(r.rateDay.length!==count||r.inventoryDay.length!==count){
      console.warn('catalog.incomplete_nights',{room:r.id,count,rates:r.rateDay.length,inventory:r.inventoryDay.length})
      return []
    }
    if(r.inventoryDay.some(d=>d.capacity<=d.held+d.confirmed))return []
    const attributes=new Map(r.roomAttribute.map(a=>[a.attribute,a]))
    if(!c.mandatory.every(k=>attributes.get(k)?.value===true&&attributes.get(k)?.provenance==='CATALOG_VERIFIED'))return []
    const sale=sales.get(r.id),onSale=new Set(sale?.night.map(n=>+n.date)),gross=(d:typeof r.rateDay[number])=>d.baseVnd+d.taxVnd+d.feeVnd
    const nights=r.rateDay.map(d=>sale&&onSale.has(+d.date)?discount(d,sale.percentOff):d).map(d=>({date:d.date.toISOString().slice(0,10),baseVnd:money(d.baseVnd),taxVnd:money(d.taxVnd),
      feeVnd:money(d.feeVnd),totalVnd:money(d.baseVnd+d.taxVnd+d.feeVnd),rateVersion:d.version}))
    const totalVnd=money(nights.reduce((sum,d)=>sum+BigInt(d.totalVnd),0n))
    if(c.budgetTotalVnd!==null&&totalVnd>c.budgetTotalVnd)return []
    const matched:string[]=[],unmatched:string[]=[],unknown:string[]=[]
    for(const {attribute,value} of c.preferences){
      const a=attributes.get(attribute)
      if(!a||a.value===null||!(a.provenance==='CATALOG_VERIFIED'||a.provenance==='CURATED_VISUAL'&&
        ['wood_material','large_window','minimalist_style'].includes(attribute)))unknown.push(attribute)
      else (a.value===value?matched:unmatched).push(attribute)
    }
    return [{room:room(r),hotelName:r.hotel.name,distanceToCenterKm:distance(center(r.hotel.location),r.hotel),
      ...(c.near?{near:{label:c.near.label,distanceKm:distance(c.near,r.hotel)}}:{}),availabilityCheckedAt:stamp,matched,unmatched,unknown,
      price:{currency:'VND',includesTaxAndFees:'YES',pricedAt:stamp,nights,totalVnd,
        ...(sale?{flashSale:flashView(sale,money(r.rateDay.reduce((sum,d)=>sum+gross(d),0n)),
          r.rateDay.filter(d=>onSale.has(+d.date)).map(d=>({date:d.date.toISOString().slice(0,10),originalTotalVnd:money(gross(d))})))}:{})}}]
  })
  return cards.sort((a,b)=>{
    const cost=a.price.totalVnd-b.price.totalVnd,score=b.matched.length-a.matched.length
    // Hotels without a known position come last.
    const far=(x:typeof a)=>(x.near?x.near.distanceKm:x.distanceToCenterKm)??Infinity,near=far(a)===far(b)?0:far(a)-far(b)
    return (c.sort==='DISTANCE_ASC'?near||score||cost:c.sort==='PRICE_ASC'?cost||score:score||a.unknown.length-b.unknown.length||(c.near?near:0)||cost)||a.room.id.localeCompare(b.room.id)
  })
}
