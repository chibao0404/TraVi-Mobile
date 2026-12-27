import type {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {closedFor,type RequestDraft} from '../../bookings/booking-requests.js'
import {day as iso,localDay} from '../../bookings/booking.view.js'
import {distance} from '../../catalog/geo.js'
import {placesIn} from '../../trips/trip-planner.js'
import {rainy,type Sight,type TripDay} from '../../trips/scheduler.js'
import type {WeatherService} from '../../weather/weather.service.js'
import {privateText} from '../intent/intent.js'
import {normalize} from '../intent/language.js'
import type {FixtureModel} from '../model/model-gateway.js'
import {type Asked,type ChatDeps,closeTurn,emptyAnswer} from './card-answer.js'
import {basicTips,openOn,sift,type Tip,unsolved,type WeatherAsk} from './weather-tips.js'

type Deps=Pick<ChatDeps,'db'|'phase'>&{model:FixtureModel,weather:WeatherService,db:PrismaClient}
/** Shown under the forecast. Every line is written by the server from checked data. */
export type Advice={date:string,kind:'VISIT'|'PACK',title:string,detail:string,place:{id:string,name:string,address:string,latitude:number|null,longitude:number|null}|null}
const DAY=86400000,heavyCodes=[65,67,75,82,86,95,96,99],most=8
const short=(d:string)=>d.slice(8)+'/'+d.slice(5,7)
const words=/\bthoi tiet\b|\bdu bao\b|\btroi (?:co )?(?:mua|nang|lanh|nong|dep|xau)\b|\bco mua\b|\bmua (?:khong|to|lon|nhieu|thi)\b|\b(?:mang|mac|chuan bi) (?:theo )?(?:do )?gi\b/
const own=/\bthoi tiet (?:cua |cho |trong |o )?(?:cac )?(?:ky (?:luu tru|nghi|o)|chuyen di|lich trinh)\b/
/** The weather of a booked stay. Without a booking open, the message has to name the booking. */
export function stayWeatherText(text:string,open:boolean){
  const q=normalize(text)
  return words.test(q)&&!/\btheo doi\b/.test(q)&&(open||own.test(q)||/\b(?:don|phong) (?:da )?dat\b|\bda dat\b|\bdat phong cua (?:minh|toi|em|anh)\b/.test(q))
}
/** One stay or saved itinerary to choose from. The app sends `ask` back as the guest's message. */
export type StayChoice={kind:'BOOKING'|'TRIP',title:string,checkIn:string,checkOut:string,ask:string}
const choice=(kind:StayChoice['kind'],title:string,from:Date,to:Date):StayChoice=>({kind,title,checkIn:iso(from),checkOut:iso(to),
  ask:'Xem thời tiết '+(kind==='BOOKING'?'kỳ ở ':'lịch trình ')+title+' '+short(iso(from))+'–'+short(iso(to))})
/** The stays a message names: the exact words of a button first, then the only one whose name appears. */
export function namedStay<T extends {choice:StayChoice}>(text:string,list:T[]):T|undefined{
  const q=normalize(text),same=list.filter(x=>normalize(x.choice.ask)===q),named=list.filter(x=>q.includes(normalize(x.choice.title)))
  return same[0]??(named.length===1?named[0]:undefined)
}
const packs={UMBRELLA:'Mang ô hoặc áo mưa',JACKET:'Mang áo ấm',SUN:'Mang mũ và kem chống nắng'}
/** Forecast of the booked dates, then: the model proposes, the server checks, asks once more when needed, and shows what holds. */
export async function answerStayWeather(t:Asked&{bookingId:string|null},{db,model,weather,phase}:Deps,read=false){
  const {id,ownerId,revision,text}=t,out=emptyAnswer(t),now=new Date()
  const live={status:{in:['PENDING','CONFIRMED']},checkOut:{gte:new Date(localDay(now,'Asia/Ho_Chi_Minh'))}}
  const rows=await db.booking.findMany({where:{ownerId,...(t.bookingId?{id:t.bookingId}:live)},include:{roomType:{select:{hotel:{include:{location:true}}}}},orderBy:[{checkIn:'asc'},{id:'asc'}],take:most})
  const trips=t.bookingId?[]:await db.savedTrip.findMany({where:{ownerId,checkOut:live.checkOut},orderBy:[{checkIn:'asc'},{id:'asc'}],take:most})
  const plain=(summary:string,status='NEEDS_INPUT')=>{out.status=status;out.summary=summary;return phase('DONE',tx=>closeTurn(tx,id,out,'stay-weather-v1')).then(()=>true)}
  const stays=[...rows.map(row=>({row,trip:null,choice:choice('BOOKING',row.roomType.hotel.name,row.checkIn,row.checkOut)})),
    ...trips.map(trip=>({row:null,trip,choice:choice('TRIP',trip.title,trip.checkIn,trip.checkOut)}))].sort((x,y)=>x.choice.checkIn.localeCompare(y.choice.checkIn))
  // Nothing booked or saved: the dates of the current search are the only stay there is.
  if(!stays.length&&!t.bookingId&&(read||own.test(normalize(text))))return false
  if(!await phase('RETRIEVING'))return true
  if(!stays.length)return plain('Bạn chưa có đơn đặt phòng nào đang hoạt động.')
  const picked=stays.length===1?stays[0]:namedStay(text,stays)
  if(!picked){
    out.stays=stays.slice(0,6).map(x=>x.choice)
    return plain('Bạn muốn xem thời tiết của kỳ nào?','ANSWER')
  }
  const b=picked.row,trip=picked.trip,place=b?b.roomType.hotel.location:await db.location.findUnique({where:{id:trip!.locationId}})
  if(!place)return plain('Lịch trình này không còn dữ liệu điểm đến.')
  const location=place,hotel=b?{name:b.roomType.hotel.name,latitude:b.roomType.hotel.latitude,longitude:b.roomType.hotel.longitude}:{name:trip!.title,latitude:location.latitude,longitude:location.longitude}
  const {checkIn,checkOut}=picked.choice,today=localDay(now,location.timezone),subject=b?'Kỳ ở ':'Lịch trình '
  const forecast=await weather.get({locationId:location.id,checkIn,checkOut}),days=forecast.days.filter(d=>d.date>=today).slice(0,most)
  if(!days.length||!forecast.fetchedAt){
    const from=new Date(Date.parse(checkIn)-15*DAY).toISOString().slice(0,10)
    return plain(checkOut<today?'Kỳ này đã qua nên không còn dự báo.':from>today?subject+hotel.name+' còn hơn 15 ngày nên chưa có dự báo. Từ '+short(from)+' bạn hỏi lại, mình sẽ gợi ý theo thời tiết.':'Mình chưa lấy được dự báo cho kỳ này. Bạn thử lại sau ít phút nhé.',from>today||checkOut<today?'ANSWER':'DEGRADED')
  }

  // 1. Facts the model may read: aliases instead of ids, no price, no account and no booking code.
  const near=(s:Sight)=>distance(hotel,s)??99
  const {sights}=await db.$transaction(tx=>placesIn(tx,{locationId:location.id,active:true}))
  const usable=sights.filter(s=>s.openRanges&&!privateText(s.name)).sort((a,z)=>z.priority-a.priority||near(a)-near(z))
  const offered=[...usable.filter(s=>!s.outdoor).slice(0,8),...usable.filter(s=>s.outdoor).slice(0,6)]
  const saved=trip??await db.savedTrip.findFirst({where:{ownerId,locationId:location.id,checkIn:{lte:b!.checkOut},checkOut:{gte:b!.checkIn}},orderBy:{updatedAt:'desc'},select:{plan:true}})
  const outdoor=new Map(sights.filter(s=>s.outdoor).map(s=>[s.id,s.name])),savedDays=(saved?.plan as {days?:TripDay[]}|null)?.days??[]
  const kinds=days.map((d,i)=>({alias:'d'+(i+1),date:d.date,rain:d.rainProbabilityPct,minC:d.temperatureMinC,maxC:d.temperatureMaxC,
    heavy:heavyCodes.includes(d.weatherCode??0)&&(d.rainProbabilityPct??100)>=50,from:d.date===checkIn?'14:00':'08:00',to:d.date===checkOut?'12:00':'20:00'}))
  const inTrip=new Set(savedDays.flatMap(d=>d.items.flatMap(i=>i.place?[i.place.id]:[])))
  const planned=savedDays.flatMap(d=>d.items.flatMap(i=>{const day=kinds.find(k=>k.date===d.date),name=i.place&&outdoor.get(i.place.id);return day&&name&&!privateText(name)?[{day:day.alias,name}]:[]})).slice(0,8)
  const places=offered.filter(s=>!inTrip.has(s.id))
  const ask:WeatherAsk={version:'weather-v1',text:text.slice(0,300),days:kinds,places:places.map((s,i)=>({alias:'p'+(i+1),name:s.name,outdoor:s.outdoor,open:s.openRanges})),
    planned:planned.map((p,i)=>({alias:'s'+(i+1),...p})),canChangeDates:!!b&&!closedFor('DATE_CHANGE',b,today)&&checkIn>today,accepted:[],rejected:[]}

  // 2. Propose, check, and ask once more with the reasons when something was refused or a rainy day is still open.
  let kept:Tip[]=[]
  try{
    const first=sift(await model.call('planner',id,ownerId,revision,ask,()=>phase('PLANNING')),ask)
    kept=first.kept
    if(first.rejected.length||unsolved(ask,kept)){
      const again={...ask,accepted:kept,rejected:first.rejected}
      kept=sift(await model.call('final',id,ownerId,revision,again,()=>phase('COMPOSING')),again).kept
    }
  }catch{
    // The checked part of the first reply stays. The rules fill in what is missing.
    out.warnings.push('Đang dùng gợi ý cơ bản.')
  }
  if(unsolved(ask,kept)||!kept.length)kept=sift(basicTips({...ask,accepted:kept}),{...ask,accepted:kept}).kept
  if(!await phase('VALIDATING'))return true

  // 3. Words and numbers come from the data, never from the model.
  const dayOf=(tip:Tip)=>kinds.find(d=>d.alias===tip.day)!
  const advice:Advice[]=kept.flatMap((tip):Advice[]=>{
    const day=dayOf(tip)
    if(tip.kind==='PACK')return [{date:day.date,kind:'PACK',title:packs[tip.item!],place:null,
      detail:tip.item==='UMBRELLA'?'Khả năng mưa '+day.rain+'%':tip.item==='JACKET'?'Thấp nhất '+Math.round(day.minC!)+'°C':'Cao nhất '+Math.round(day.maxC!)+'°C'}]
    if(tip.kind!=='VISIT')return []
    const place=places[Number(tip.place!.slice(1))-1],hours=openOn(day,ask.places.find(p=>p.alias===tip.place)!)!,instead=ask.planned.find(p=>p.alias===tip.instead)
    return [{date:day.date,kind:'VISIT',title:(instead?'Đổi sang ':'Ghé ')+place.name,place:{id:place.id,name:place.name,address:place.address,latitude:place.latitude,longitude:place.longitude},
      detail:[place.outdoor?'Ngoài trời, khả năng mưa chỉ '+day.rain+'%':'Trong nhà, hợp ngày khả năng mưa '+day.rain+'%','mở '+hours[0]+'–'+hours[1],instead?'thay cho '+instead.name+' trong lịch trình đã lưu':''].filter(Boolean).join(', ')+'.'}]
  }).sort((a,z)=>a.date.localeCompare(z.date)||a.kind.localeCompare(z.kind)*-1)
  const bad=kinds.filter(d=>(d.rain??0)>=rainy||d.heavy),known=kinds.filter(d=>d.rain!==null)
  const change=!!b&&kept.some(k=>k.kind==='DATE_CHANGE')&&!await db.bookingRequest.count({where:{bookingId:b.id,kind:'DATE_CHANGE',status:'OPEN'}})
  if(change)out.request={bookingId:b.id,kind:'DATE_CHANGE',context:[],message:'Dự báo mưa nhiều trong kỳ '+short(checkIn)+'–'+short(checkOut)+'. Mình muốn hỏi khách sạn có thể đổi sang ngày khác không.'} satisfies RequestDraft
  out.summary=[(forecast.freshness==='STALE'?'Theo dự báo cũ, '+subject.toLowerCase():subject)+hotel.name+' '+short(checkIn)+'–'+short(checkOut)+(bad.length?' có '+bad.length+' ngày dễ mưa: '+bad.map(d=>short(d.date)).join(', ')+'.':known.length?' chưa có ngày nào dễ mưa.':' có dự báo nhưng thiếu số liệu mưa.'),
    forecast.missingDates.length?'Còn '+forecast.missingDates.length+' ngày chưa có dự báo.':'',
    advice.length?'Mình gợi ý bên dưới, đã đối chiếu với dự báo và giờ mở cửa.':bad.length?'Mình chưa tìm được điểm trong nhà mở cửa phù hợp.':'Bạn chưa cần đổi gì.',
    change?'Mưa kéo dài phần lớn kỳ ở nên mình soạn sẵn câu hỏi đổi ngày. Bạn xem rồi bấm gửi nếu muốn.':'',
    advice.some(a=>a.title.startsWith('Đổi'))?'Lịch trình đã lưu chưa thay đổi, bạn tự sửa trong Chuyến đi.':''].filter(Boolean).join(' ')
  if(advice.length)out.advice=advice
  const key=randomUUID()
  out.evidenceRefs.push(key)
  out.evidence.push({id:key,kind:'WEATHER',resourceId:location.id,version:null,observedAt:forecast.fetchedAt,
    excerpt:days.map(d=>d.date+' · '+(d.rainProbabilityPct===null?'—':d.rainProbabilityPct+'%')+' · '+(d.weatherCode??'')).join('\n')})
  out.warnings.push(forecast.source==='FIXTURE'?'Dữ liệu mô phỏng':'Open-Meteo')
  if(t.bookingId)out.actions.push({type:'VIEW_WEATHER',resourceId:location.id,label:'Xem thời tiết đầy đủ'})
  await phase('DONE',async tx=>{
    if(!await (b?tx.booking.count({where:{id:b.id,ownerId,version:b.version}}):tx.savedTrip.count({where:{id:trip!.id,ownerId,version:trip!.version}})))throw Error('STALE_BOOKING')
    if(await tx.attraction.count({where:{id:{in:advice.flatMap(a=>a.place?[a.place.id]:[])},active:true}})!==advice.filter(a=>a.place).length)throw Error('STALE_PLACE')
    for(const {version,...e} of out.evidence)await tx.evidence.create({data:{...e,turnId:id,resourceVersion:version}})
    await closeTurn(tx,id,out,'stay-weather-v1')
  })
  return true
}
