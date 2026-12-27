// Asks two public services once and keeps the answers next to the hotel data:
// Open-Meteo geocoding for the centre of a city, OSRM for the road from that centre to each hotel.
// Only public hotel and city positions are sent. Usage: node apps/api/scripts/measure-hotels.mjs <folder with hotels.json>
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {openDatabase} from '../dist/core/database.js'
import {cityOf} from '../dist/seed/hotel-cities.js'

const folder=process.argv[2],hotels=JSON.parse(await readFile(join(folder,'hotels.json'),'utf8'))
const pause=ms=>new Promise(done=>setTimeout(done,ms))
async function get(url){
  const r=await fetch(url,{headers:{'User-Agent':'hotel-distance-script'},signal:AbortSignal.timeout(30000)})
  if(!r.ok)throw Error(new URL(url).hostname+' '+r.status)
  return r.json()
}
const straight=(a,b)=>{
  const rad=Math.PI/180,x=Math.sin((b.latitude-a.latitude)*rad/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((b.longitude-a.longitude)*rad/2)**2
  return 2*6371*Math.asin(Math.sqrt(x))
}
const db=openDatabase(process.env.DATABASE_URL),groups=Map.groupBy(hotels,cityOf),out={measuredAt:new Date().toISOString(),cities:{},hotels:{}}
try{
  const known=new Map((await db.location.findMany()).map(l=>[l.label,l]))
  for(const [label,list] of groups){
    const row=known.get(label)
    let center=row?.centerLatitude!=null?{name:row.centerName,latitude:row.centerLatitude,longitude:row.centerLongitude,source:'location'}:null
    if(!center){
      const name={'Ninh Bình':'Hoa Lư'}[label]??label
      const found=(await get('https://geocoding-api.open-meteo.com/v1/search?count=10&language=vi&countryCode=VN&name='+encodeURIComponent(name))).results??[]
      // Several places share a name. The one closest to these hotels is meant.
      const [near]=found.map(f=>({f,km:Math.min(...list.map(h=>straight(f,h)))})).sort((a,b)=>a.km-b.km)
      if(near&&near.km<15)center={name:null,latitude:near.f.latitude,longitude:near.f.longitude,source:'geocoding-api.open-meteo.com'}
      await pause(300)
    }
    out.cities[label]=center
    if(!center){console.warn('No centre:',label,list.length);continue}
    const points=[center,...list].map(p=>p.longitude+','+p.latitude).join(';')
    const {code,distances:[row0]}=await get('https://router.project-osrm.org/table/v1/driving/'+points+'?sources=0&annotations=distance')
    if(code!=='Ok')throw Error(label+' '+code)
    list.forEach((h,i)=>{out.hotels[h.id]={roadKm:row0[i+1]===null?null:Math.round(row0[i+1]/100)/10,straightKm:Math.round(straight(center,h)*10)/10}})
    console.log(label,list.length,list.map(h=>out.hotels[h.id].roadKm).join(' '))
    await pause(1100)
  }
}finally{await db.$disconnect()}
await writeFile(join(folder,'distances.json'),JSON.stringify(out,null,1))
