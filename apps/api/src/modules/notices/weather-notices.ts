import type {Prisma,PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import type {PgBoss} from 'pg-boss'
import {denial,day as iso,detail,localDay} from '../bookings/booking.view.js'
import {type Day,validate} from '../weather/weather.adapters.js'

const DAY=86400000,HOUR=3600000,zone='Asia/Ho_Chi_Minh'
/** Daily notices go out at 7:00 in Vietnam and are prepared a few days ahead. */
const morning=7,lateHour=21,daysAhead=5,recentSearch=7*DAY,freshForecast=6*HOUR,quietAfterAlert=DAY
/** Vietnamese wind scale: level 7 starts at 50 km/h and level 8, storm force, at 62. Heavy rain is 50 mm a day and very heavy 100. */
const wind={bad:50,severe:62},rain={bad:50,severe:100},likelyRain=70,rainyDay=60
const heavyCodes=[65,67,75,82,86,95,96,99]
export type Level='WEATHER'|'SEVERE'

const short=(date:string)=>date.slice(8)+'/'+date.slice(5,7)
const plus=(date:string,n:number)=>iso(new Date(Date.parse(date)+n*DAY))
const condition=(code:number|null)=>code===null?null:code===0?'trời quang':code<=3?'có mây':code<=48?'sương mù':code<=57?'mưa phùn':
  [65,67,82].includes(code)?'mưa to':code<=67||code<=82&&code>=80?'có mưa':code<=77||code<=86?'có tuyết':'có dông'
export function level(d:Day):Level|null{
  const gust=d.gustKmh??0,mm=d.rainMm??0,chance=d.rainProbabilityPct??0
  if(gust>=wind.severe||mm>=rain.severe)return 'SEVERE'
  return gust>=wind.bad||mm>=rain.bad||chance>=likelyRain&&mm>=10||heavyCodes.includes(d.weatherCode??0)&&(d.rainProbabilityPct??100)>=50?'WEATHER':null
}
function facts(d:Day){
  const {temperatureMinC:low,temperatureMaxC:high}=d
  return [condition(d.weatherCode),low!==null&&high!==null&&Math.round(low)+'–'+Math.round(high)+'°C',
    d.rainProbabilityPct!==null&&'khả năng mưa '+d.rainProbabilityPct+'%',(d.rainMm??0)>=10&&'lượng mưa khoảng '+Math.round(d.rainMm!)+' mm',
    (d.gustKmh??0)>=wind.bad&&'gió giật tới '+Math.round(d.gustKmh!)+' km/h'].filter(Boolean).join(', ')
}
type City={id:string,label:string,forecastId:string,days:Map<string,Day>,sights:{id:string,name:string,outdoor:boolean}[]}
/** Only real stored forecasts count. A city without a recent one gets no notice. */
async function cities(db:PrismaClient,now:Date){
  const found=new Map<string,City>()
  for(const {id,label} of await db.location.findMany({select:{id:true,label:true}})){
    const row=await db.forecastSnapshot.findFirst({where:{locationId:id,source:'OPEN_METEO',fetchedAt:{gte:new Date(+now-freshForecast),lte:now}},orderBy:{fetchedAt:'desc'}})
    if(!row)continue
    const sights=await db.attraction.findMany({where:{locationId:id,active:true},orderBy:[{priority:'desc'},{name:'asc'}],select:{id:true,name:true,outdoor:true}})
    try{found.set(id,{id,label,forecastId:row.id,days:new Map(validate(row.days as Day[]).map(d=>[d.date,d])),sights})}catch{/* Ignore invalid stored data. */}
  }
  return found
}
type Draft=Omit<Prisma.NotificationUncheckedCreateInput,'id'|'watchId'>
function daily(ownerId:string,date:string,city:City,arrival:string|null,at:Date):Draft|null{
  const target=arrival&&arrival>date?arrival:date,weather=city.days.get(target)
  if(!weather)return null
  const wet=(weather.rainProbabilityPct??0)>=rainyDay||!!level(weather)
  const fits=city.sights.filter(x=>x.outdoor!==wet).slice(0,8),from=Date.parse(date)/DAY*2
  const picks=[...new Set([0,1].map(i=>fits[(from+i)%fits.length]))].filter(Boolean)
  const wait=(Date.parse(target)-Date.parse(date))/DAY
  return {ownerId,kind:'DAILY',targetType:'LOCATION',targetId:city.id,forecastId:city.forecastId,fingerprint:'daily:'+ownerId+':'+date,affectedDates:[target],
    title:wait?'Còn '+wait+' ngày nữa bạn đến '+city.label:'Thời tiết '+city.label+' hôm nay',
    body:(wait?'Dự báo ngày '+short(target)+': ':'')+facts(weather)+'.'+(picks.length?' Gợi ý '+(wet?'trong nhà':'ngoài trời')+': '+picks.map(x=>x.name).join(', ')+'.':''),
    actions:picks.map(x=>({type:'PLACE',id:x.id,name:x.name})),deliverAt:at}
}
/** Writes every weather notice from stored forecasts, bookings and places. Running it again changes nothing new. */
export async function weatherNotices(db:PrismaClient,now=new Date()){
  const today=localDay(now,zone),hour=(+now+7*HOUR)%DAY/HOUR,known=await cities(db,now)
  const bookings=await db.booking.findMany({where:{status:{in:['PENDING','CONFIRMED']},checkOut:{gte:new Date(today)}},orderBy:[{checkIn:'asc'},{id:'asc'}],
    include:{...detail,roomType:{select:{hotel:{select:{name:true,locationId:true,location:{select:{timezone:true}}}}}}}})
  const kept:string[]=[]
  for(const b of bookings){
    const {hotel}=b.roomType,city=known.get(hotel.locationId)
    if(!city)continue
    const stay=[...city.days.values()].filter(d=>d.date>=today&&d.date>=iso(b.checkIn)&&d.date<=iso(b.checkOut))
    const bad=stay.filter(level),worst:Level=bad.some(d=>level(d)==='SEVERE')?'SEVERE':'WEATHER'
    const earlier=await db.notification.findMany({where:{targetId:b.id,targetType:'BOOKING',kind:{in:['WEATHER','SEVERE']},suppressedAt:null},orderBy:{deliverAt:'desc'}})
    if(!bad.length){
      // The forecast got better, so an old warning must not stay in the list.
      if(stay.length)await db.notification.updateMany({where:{id:{in:earlier.map(x=>x.id)}},data:{suppressedAt:now}})
      continue
    }
    const dates=bad.map(d=>d.date),last=earlier[0]
    const covered=last&&(last.kind==='SEVERE'||worst==='WEATHER')
    if(covered&&(+now-+last.deliverAt<quietAfterAlert||dates.every(d=>(last.affectedDates as string[]).includes(d))))continue
    const inside=city.sights.filter(x=>!x.outdoor).slice(0,3),refused=denial(b,now)
    const support=refused?'Đơn này không hủy được trong app: '+refused[0].toLowerCase()+refused.slice(1):'Theo chính sách của đơn, bạn hủy được trước ngày nhận phòng '+short(iso(b.checkIn))+'.'
    const data:Draft={ownerId:b.ownerId,kind:worst,targetType:'BOOKING',targetId:b.id,targetRevision:b.version,forecastId:city.forecastId,
      fingerprint:['weather',b.id,worst,today,dates.join('_')].join(':'),affectedDates:dates,
      title:worst==='SEVERE'?'Thời tiết nguy hiểm ở '+city.label:'Thời tiết xấu trong kỳ nghỉ ở '+city.label,
      body:[bad.slice(0,3).map(d=>short(d.date)+': '+facts(d)).join('; ')+(bad.length>3?'; và '+(bad.length-3)+' ngày khác':'')+'.',
        worst==='SEVERE'&&'Hãy theo dõi bản tin chính thức và hạn chế ra ngoài. '+support,
        inside.length&&(worst==='SEVERE'?'Khi thời tiết an toàn, chỗ trong nhà: ':'Thay thế trong nhà: ')+inside.map(x=>x.name).join(', ')+'.'].filter(Boolean).join(' '),
      actions:[...inside.map(x=>({type:'PLACE',id:x.id,name:x.name})),...(worst==='SEVERE'?[{type:refused?'CANCEL_CLOSED':'CANCEL_OPEN'}]:[])],deliverAt:now}
    await db.notification.updateMany({where:{id:{in:earlier.map(x=>x.id)}},data:{suppressedAt:now}})
    await db.notification.createMany({skipDuplicates:true,data:[{...data,id:randomUUID()}]})
  }
  // The city of the nearest trip, or else of the latest search this week.
  const searches=await db.searchContext.findMany({where:{updatedAt:{gte:new Date(+now-recentSearch)}},orderBy:{updatedAt:'desc'},distinct:['ownerId'],select:{ownerId:true,criteria:true}})
  const searched=new Map(searches.map(x=>[x.ownerId,(x.criteria as {locationId?:string}).locationId]))
  for(const ownerId of new Set([...bookings.map(b=>b.ownerId),...searched.keys()])){
    for(let n=0;n<daysAhead;n++){
      const date=plus(today,n),due=new Date(Date.parse(date)+(morning-7)*HOUR)
      if(!n&&hour>=lateHour)continue
      const trip=bookings.find(b=>b.ownerId===ownerId&&iso(b.checkOut)>=date&&known.get(b.roomType.hotel.locationId)?.days.has(iso(b.checkIn)>date?iso(b.checkIn):date))
      const city=known.get(trip?.roomType.hotel.locationId??searched.get(ownerId)??'')
      const draft=city&&daily(ownerId,date,city,trip?iso(trip.checkIn):null,due>now?due:now)
      if(!draft)continue
      kept.push(draft.fingerprint)
      await db.notification.createMany({skipDuplicates:true,data:[{...draft,id:randomUUID()}]})
      const {deliverAt:_,fingerprint,...newer}=draft
      await db.notification.updateMany({where:{fingerprint,deliverAt:{gt:now}},data:newer})
    }
  }
  await db.notification.deleteMany({where:{kind:'DAILY',deliverAt:{gt:now},fingerprint:{notIn:kept}}})
}
export async function startNoticeJobs(db:PrismaClient,boss:PgBoss){
  const name='notice.weather'
  await boss.createQueue(name,{retryLimit:2,retryDelay:30})
  await boss.work(name,async()=>weatherNotices(db))
  await boss.schedule(name,'*/10 * * * *')
  await boss.send(name,{},{startAfter:5})
}
