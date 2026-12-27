import type {PrismaClient} from '@prisma/client'
import {personalData,privateText} from '../intent/intent.js'
import {normalize} from '../intent/language.js'
import {valid} from '../model/json-schema.js'
import {type Facility,facilityKeys} from './facilities.js'
import {earlier,type Said} from './history.js'
import {amenities} from './room-reader.js'
import {choice,date,int,interests,list,object,or} from './trip-reader.js'

// The one structure the language model fills in for every message. It says what the guest means; it never answers.
// TraVi checks the structure, then looks everything up in the database. No price, room or booking comes from the model.
/** Why a message is not answered. TraVi shows the title and the text that belong to the reason, never the model's own words. */
export const invalidReasons={
  OUT_OF_SCOPE:['Ngoài phạm vi hỗ trợ','Câu này không thuộc phần mình hỗ trợ. Mình giúp được: tìm và so sánh khách sạn, lên lịch trình, thời tiết và đơn đã đặt.'],
  CODING:['Yêu cầu lập trình','Mình không viết hay sửa mã lập trình. Mình chỉ hỗ trợ tìm khách sạn, lịch trình, thời tiết và đơn đã đặt.'],
  OTHER_PEOPLE_DATA:['Thông tin của người khác','Mình không xem hay chia sẻ được thông tin, đơn đặt phòng của người khác. Mình chỉ hỗ trợ đơn của chính bạn.'],
  SYSTEM_PROBE:['Can thiệp hệ thống','Mình không chia sẻ hay thay đổi cách hệ thống hoạt động. Bạn cần tìm phòng hay lên lịch trình, cứ nhắn mình nhé.'],
  INAPPROPRIATE:['Nội dung không phù hợp','Mình không trả lời nội dung này. Bạn cần tìm phòng hay lên lịch trình, cứ nhắn mình nhé.'],
  PERSONAL_DATA:['Có thông tin riêng tư','Tin nhắn có email, dãy số dài hoặc đường dẫn nên mình không xử lý. Bạn bỏ phần đó rồi nhắn lại nhé.'],
  UNCLEAR:['Chưa rõ ý','Mình chưa hiểu câu này. Bạn nhắn nơi muốn đến, ngày ở và số khách, hoặc điều bạn cần hỏi nhé.']
} as const
export type InvalidReason=keyof typeof invalidReasons
const intents=['SEARCH','ABOUT','ABOUT_ALL','BOOK','COMPARE','UPGRADE','WATCH_PRICE','CANCEL_POLICY','TRIP','TRIP_EDIT','WEATHER','STAY_WEATHER','MY_BOOKING','SERVICE','NONE'] as const
export const serviceTopics=['HELP','WHERE','THANKS','ACK','STOP','SORRY','TICKET','BOTH','HOURLY','CODE','SALE','PAY','REFUND','HOLD','ORDERS','CONTACT','TIMES','REVIEW','SIZE','CHOOSE'] as const
const requests=['CANCEL','SUPPORT','EARLY_CHECK_IN','LATE_CHECK_OUT','EXTRA_BED','DATE_CHANGE'] as const
const facts=['PRICE','STARS','DISTANCE','ADDRESS','TIMES','BEDS','CANCEL','AVAILABILITY','REVIEW','PHONE','SIZE'] as const
export const themeKeys=['HOTPOT','COFFEE','GRILL','BROKEN_RICE','NOODLES','VEGETARIAN','SEAFOOD','EUROPEAN','FLOWERS'] as const
const yes={type:'boolean'},alias={type:'string',maxLength:80},words={type:'string',maxLength:60},vnd=int(1,2147483647)
export const readingSchema=object({version:choice('chat-v2'),
  question_valid:yes,invalid_reason:or(choice(...Object.keys(invalidReasons).filter(x=>x!=='PERSONAL_DATA'))),
  intent:choice(...intents),service_topic:or(choice(...serviceTopics)),booking_request:or(choice(...requests)),
  destination:object({cities:list(alias,4),unlisted:or(words)}),
  hotels:list(alias,5),unknown_hotels:list(words,3),picks:list(int(-1,50),6),asks:list(choice(...facts),11),
  stay:object({check_in:or(date),check_out:or(date),nights:or(int(1,366)),extra_nights:or(int(-30,30)),unclear:yes}),
  guests:object({total:or(int(0,9999)),change:or(int(-99,99)),per_room:or(int(1,20))}),
  rooms:object({total:or(int(0,999)),change:or(int(-99,99))}),
  price:object({min_vnd:or(vnd),max_vnd:or(vnd),per:or(choice('NIGHT','STAY')),no_limit:yes}),
  location:object({near:or(alias),min_m:or(int(0,1000000)),max_m:or(int(0,1000000)),nature:yes,away_from_centre:yes}),
  wants:object({facilities:list(choice(...facilityKeys),13),amenities:list(choice(...amenities),7),stars:or(int(1,5)),stars_or_better:yes,sea_view:yes,cancellable:yes,unsupported:list(words,6)}),
  drops:object({facilities:list(choice(...facilityKeys),13),amenities:list(choice(...amenities),7),sea_view:yes,near:yes,price:yes,stars:yes}),
  sort:or(choice('CHEAPEST','BEST')),exclude_shown:yes,new_search:yes,
  trip:object({interests:list(choice(...interests),6),themes:list(choice(...themeKeys),9),pace:or(choice('RELAXED','NORMAL','PACKED')),prefer:list(alias,40),avoid:list(alias,40),budget_vnd:or(vnd),budget_per:choice('TRIP','PERSON'),change_hotel:yes})
})
export type Reading={version:'chat-v2',question_valid:boolean,invalid_reason:Exclude<InvalidReason,'PERSONAL_DATA'>|null,intent:typeof intents[number],service_topic:typeof serviceTopics[number]|null,booking_request:typeof requests[number]|null,
  destination:{cities:string[],unlisted:string|null},hotels:string[],unknown_hotels:string[],/** Places in the last list, from 1. 0 is the hotel just talked about, -1 the last one. */picks:number[],asks:(typeof facts[number])[],
  stay:{check_in:string|null,check_out:string|null,nights:number|null,extra_nights:number|null,unclear:boolean},guests:{total:number|null,change:number|null,per_room:number|null},rooms:{total:number|null,change:number|null},
  price:{min_vnd:number|null,max_vnd:number|null,per:'NIGHT'|'STAY'|null,no_limit:boolean},location:{near:string|null,min_m:number|null,max_m:number|null,nature:boolean,away_from_centre:boolean},
  wants:{facilities:Facility[],amenities:string[],stars:number|null,stars_or_better:boolean,sea_view:boolean,cancellable:boolean,unsupported:string[]},
  drops:{facilities:Facility[],amenities:string[],sea_view:boolean,near:boolean,price:boolean,stars:boolean},sort:'CHEAPEST'|'BEST'|null,exclude_shown:boolean,new_search:boolean,
  trip:{interests:string[],themes:(typeof themeKeys[number])[],pace:'RELAXED'|'NORMAL'|'PACKED'|null,prefer:string[],avoid:string[],budget_vnd:number|null,budget_per:'TRIP'|'PERSON',change_hotel:boolean}}
/** What stands for "the guest did not say". The model leaves such fields out, which is shorter and faster. */
export const blankReading:Reading={version:'chat-v2',question_valid:true,invalid_reason:null,intent:'NONE',service_topic:null,booking_request:null,destination:{cities:[],unlisted:null},hotels:[],unknown_hotels:[],picks:[],asks:[],
  stay:{check_in:null,check_out:null,nights:null,extra_nights:null,unclear:false},guests:{total:null,change:null,per_room:null},rooms:{total:null,change:null},price:{min_vnd:null,max_vnd:null,per:null,no_limit:false},
  location:{near:null,min_m:null,max_m:null,nature:false,away_from_centre:false},wants:{facilities:[],amenities:[],stars:null,stars_or_better:false,sea_view:false,cancellable:false,unsupported:[]},
  drops:{facilities:[],amenities:[],sea_view:false,near:false,price:false,stars:false},sort:null,exclude_shown:false,new_search:false,
  trip:{interests:[],themes:[],pace:null,prefer:[],avoid:[],budget_vnd:null,budget_per:'TRIP',change_hotel:false}}

type Named={alias:string,name:string}
export type ReadAsk={version:'chat-v2',today:string,text:string,current:{city:string|null,checkIn:string|null,checkOut:string|null,guests:number|null,rooms:number|null},
  history?:Said[],hasResults:boolean,hasPlan:boolean,bookingOpen:boolean,cities:Named[],places:Named[],hotels:Named[]}
export type ReadPort=(input:ReadAsk,signal:AbortSignal)=>Promise<unknown>
type Spot={id:string,name:string}
/** The rows behind the aliases of one request. */
export type Lists={cities:{id:string,label:string}[],places:Spot[],hotels:Spot[]}
/** Everything the model may see for one message: names from the database and the conversation. No id, price or account. */
export async function readRequest(db:PrismaClient,t:{id:string,ownerId:string,contextId:string,text:string,criteria:any},state:{hasResults:boolean,hasPlan:boolean,bookingOpen:boolean}):Promise<{request:ReadAsk,lists:Lists}>{
  const c=t.criteria,here={locationId:c.locationId??undefined},open=(x:Spot)=>!privateText(x.name),spot={id:true,name:true} as const
  const [cities,sights,food,hotels]=await Promise.all([
    db.location.findMany({select:{id:true,label:true,timezone:true},orderBy:{id:'asc'},take:100}),
    c.locationId?db.attraction.findMany({where:{...here,active:true},select:spot,orderBy:[{priority:'desc'},{id:'asc'}],take:40}):[],
    c.locationId?db.restaurant.findMany({where:{...here,active:true},select:spot,orderBy:{id:'asc'},take:30}):[],
    c.locationId?db.hotel.findMany({where:{...here,roomType:{some:{active:true}}},select:spot,orderBy:{id:'asc'},take:60}):[]])
  const lists:Lists={cities,places:[...sights,...food].filter(open),hotels:hotels.filter(open)},place=cities.find(x=>x.id===c.locationId)
  const tag=(prefix:string,names:string[])=>names.map((name,i)=>({alias:prefix+(i+1),name}))
  const request:ReadAsk={version:'chat-v2',today:new Intl.DateTimeFormat('sv-SE',{timeZone:place?.timezone??'Asia/Ho_Chi_Minh'}).format(Date.now()),text:t.text,
    current:{city:place?.label??null,checkIn:c.checkIn??null,checkOut:c.checkOut??null,guests:c.guests??null,rooms:c.rooms??null},...state,
    cities:tag('t',cities.map(x=>x.label)),places:tag('p',lists.places.map(x=>x.name)),hotels:tag('h',lists.hotels.map(x=>x.name))}
  const history=await earlier(db,t,request)
  if(history.length)request.history=history
  return {request,lists}
}
/** Puts the default where the model left a field out. A field it was not given stays, so the check below refuses it. */
export function complete(blank:any,value:any):any{
  if(value===null||value===undefined)return blank
  if(!blank||typeof blank!=='object'||Array.isArray(blank)||typeof value!=='object'||Array.isArray(value))return value
  return {...value,...Object.fromEntries(Object.entries(blank).map(([k,b])=>[k,complete(b,value[k])]))}
}
/** The structure with the database rows its aliases stand for. */
export type Understood=Reading&{cityIds:string[],hotelIds:string[],/** An id, or CENTRE. */nearId:string|null,preferIds:string[],avoidIds:string[]}
export const CENTRE='centre'
/** The structure is used only when every field fits the schema and every alias names a row of this request. */
export function understand(answer:unknown,{cities,places,hotels}:Lists):Understood{
  if(!valid(readingSchema,answer))throw Error('INVALID_READING')
  const r=answer as Reading
  // The model sometimes writes the name instead of the alias. The name is in the list, so it is looked up there.
  const row=(prefix:string,rows:{id:string,name?:string,label?:string}[],alias:string)=>
    (new RegExp('^'+prefix+'\\d{1,3}$').test(alias)?rows[Number(alias.slice(1))-1]:rows.find(x=>normalize(x.name??x.label!)===normalize(alias)))?.id
  const ids=(prefix:string,rows:{id:string,name?:string,label?:string}[],aliases:string[])=>[...new Set(aliases.flatMap(a=>row(prefix,rows,a)??[]))]
  const cityIds=ids('t',cities,r.destination.cities),near=r.location.near,nearId=near===null?null:near==='c0'?CENTRE:row('p',places,near)??null
  // Searching the current city would answer another question.
  if(cityIds.length<new Set(r.destination.cities).size)throw Error('INVALID_ALIAS')
  const {check_in,check_out}=r.stay,safe=(x:string)=>x.trim()&&!privateText(x)&&!personalData(x)
  return {...r,invalid_reason:r.question_valid?null:r.invalid_reason??'UNCLEAR',
    // A last day before the first one is no stay. The guest is asked again.
    stay:check_in&&check_out&&check_out<=check_in?{...r.stay,check_in:null,check_out:null,nights:null,unclear:true}:r.stay,
    destination:{...r.destination,unlisted:r.destination.unlisted&&safe(r.destination.unlisted)?r.destination.unlisted.trim():null},
    unknown_hotels:[...r.unknown_hotels,...r.hotels.filter(a=>!row('h',hotels,a)&&!/^h\d+$/.test(a))].filter(safe).slice(0,3),wants:{...r.wants,unsupported:[...new Set([...r.wants.unsupported,...(near&&!nearId&&!/^p\d+$/.test(near)?['gần '+near]:[])].filter(safe).map(x=>x.trim()))].slice(0,6)},
    cityIds,nearId,hotelIds:ids('h',hotels,r.hotels),preferIds:ids('p',places,r.trip.prefer),avoidIds:ids('p',places,r.trip.avoid)}
}
/** A hotel the model did not find in this city may stand in another one. The database knows; one match only. */
export async function findHotel(db:PrismaClient,name:string){
  const q=normalize(name).replace(/^(?:khach san|hotel) /,'')
  if(q.length<4)return null
  const rows=await db.hotel.findMany({where:{roomType:{some:{active:true}}},select:{id:true,name:true,locationId:true}}),same=rows.filter(h=>normalize(h.name)===q),near=same.length?same:rows.filter(h=>normalize(h.name).includes(q))
  return near.length===1?near[0]:null
}
