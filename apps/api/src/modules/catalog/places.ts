import type {Tx} from '../../core/transaction.js'

type Kind='CITY'|'ATTRACTION'|'HOTEL'|'RESTAURANT'
export type Place={kind:Kind,id:string,name:string,address:string|null,locationId:string,locationLabel:string,latitude:number,longitude:number}
const order:Kind[]=['CITY','ATTRACTION','HOTEL','RESTAURANT']
export const fold=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
/** Lower is better. Null when a typed word is in neither the name, the address nor the city. */
function score(query:string,place:Place){
  const name=fold(place.name),all=' '+name+' '+fold(place.address??'')+' '+fold(place.locationLabel)
  if(!query.split(' ').every(word=>all.includes(' '+word)))return null
  return name===query?0:name.startsWith(query)?1:(' '+name).includes(' '+query)?2:query.split(' ').every(word=>(' '+name).includes(' '+word))?3:4
}
/** Places with a known position whose name or address starts words the guest typed, with or without accents. */
export async function findPlaces(tx:Tx,text:string,limit=10){
  const query=fold(text)
  if(!query)return []
  const at={id:true,name:true,address:true,latitude:true,longitude:true,location:{select:{id:true,label:true}}} as const
  const known={latitude:{not:null},longitude:{not:null}}
  const cities=await tx.location.findMany({select:{id:true,label:true,latitude:true,longitude:true}})
  const attractions=await tx.attraction.findMany({where:{active:true},select:at})
  const hotels=await tx.hotel.findMany({where:{...known,roomType:{some:{active:true}}},select:at})
  const restaurants=await tx.restaurant.findMany({where:{...known,active:true},select:at})
  const of=(kind:Kind,rows:typeof hotels):Place[]=>rows.map(({location,...x})=>({kind,...x,latitude:x.latitude!,longitude:x.longitude!,locationId:location.id,locationLabel:location.label}))
  const places=[...cities.map(x=>({kind:'CITY' as const,id:x.id,name:x.label,address:null,locationId:x.id,locationLabel:x.label,latitude:x.latitude,longitude:x.longitude})),
    ...of('ATTRACTION',attractions),...of('HOTEL',hotels),...of('RESTAURANT',restaurants)]
  return places.flatMap(place=>{const n=score(query,place);return n===null?[]:[{place,n}]})
    .sort((a,b)=>a.n-b.n||order.indexOf(a.place.kind)-order.indexOf(b.place.kind)||a.place.name.localeCompare(b.place.name,'vi')||a.place.id.localeCompare(b.place.id))
    .slice(0,limit).map(x=>x.place)
}
