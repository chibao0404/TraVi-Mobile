import type {Tx} from '../../core/transaction.js'

type Kind='CITY'|'ATTRACTION'|'HOTEL'|'RESTAURANT'
export type Place={kind:Kind,id:string,name:string,address:string|null,locationId:string,locationLabel:string,latitude:number,longitude:number,sale?:PlaceSale}
/** The best Flash Sale running at a hotel right now. Its nights and prices are read again from the room's calendar. */
export type PlaceSale={roomId:string,roomName:string,percentOff:number,from:string,to:string,endsAt:string}
const order:Kind[]=['CITY','ATTRACTION','HOTEL','RESTAURANT']
export const fold=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
/** Edits between two words, counted only up to what a slip of the finger explains. */
function slip(a:string,b:string){
  if(a.length<6||a[0]!==b[0]||Math.abs(a.length-b.length)>2)return false
  let row=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++)row=row.reduce<number[]>((next,_,j)=>[...next,j?Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(a[i-1]!==b[j-1])):i],[])
  return row[b.length]<=(a.length>8?2:1)
}
/** Lower is better. Null when a typed word is in neither the name, the address nor the city. */
function score(query:string,place:Place){
  const name=fold(place.name),all=' '+name+' '+fold(place.address??'')+' '+fold(place.locationLabel)
  const words=query.split(' ')
  if(!words.every(word=>all.includes(' '+word))){
    // A misspelt long word still finds its place, after every exact match.
    const tokens=all.trim().split(' ')
    return words.every(word=>all.includes(' '+word)||tokens.some(token=>slip(word,token)))?5:null
  }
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
  const found=places.flatMap(place=>{const n=score(query,place);return n===null?[]:[{place,n}]})
    .sort((a,b)=>a.n-b.n||order.indexOf(a.place.kind)-order.indexOf(b.place.kind)||a.place.name.localeCompare(b.place.name,'vi')||a.place.id.localeCompare(b.place.id))
    .slice(0,limit).map(x=>x.place)
  const now=new Date(),ids=found.filter(x=>x.kind==='HOTEL').map(x=>x.id)
  if(!ids.length)return found
  const sales=await tx.flashSale.findMany({where:{active:true,submittedBy:{not:null},startsAt:{lte:now},endsAt:{gt:now},claimed:{lt:tx.flashSale.fields.quota},
    roomType:{active:true,hotelId:{in:ids}},night:{some:{date:{gte:new Date(now.toISOString().slice(0,10))}}}},
    include:{roomType:{select:{name:true,hotelId:true}}},orderBy:[{percentOff:'desc'},{id:'asc'}]})
  const day=(d:Date)=>d.toISOString().slice(0,10)
  return found.map(x=>{
    const s=x.kind==='HOTEL'&&sales.find(s=>s.roomType.hotelId===x.id)
    return s?{...x,sale:{roomId:s.roomId,roomName:s.roomType.name,percentOff:s.percentOff,from:day(s.stayFrom),to:day(s.stayTo),endsAt:s.endsAt.toISOString()}}:x
  })
}
