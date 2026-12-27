import type {Said} from './history.js'
import {droppedFacilities,facilitiesOf,type Facility,takesBack} from './facilities.js'
import {type Band,bandOf,unknownFrom} from './distance-wish.js'
import {canonical,normalize,veto} from '../intent/language.js'
import {dropsSea,wantsSea} from './sea-view.js'
import {unlistedPlace} from './elsewhere.js'
import {roomCount} from './room-count.js'
import {afterAll,freePrice,priceRange,wantsBest} from './stay-words.js'
import {choice,date,int,list,money,object,or,parts,says,stayOf} from './trip-reader.js'

// Step 1 of a room search: turn one message into wishes. Nothing is searched here.
// A real model replaces FixtureModel.room. It sees names and aliases only, never prices, profiles or paid hotels.
export const amenities=['wifi','desk','double_bed','single_bed','large_window','wood_material','minimalist_style'] as const
type Named={alias:string,name:string}
export type RoomAsk={version:'room-v1',today:string,text:string,current:{city:string,checkIn:string|null,checkOut:string|null,guests:number|null},
  /** Earlier messages, only to understand what this one points at. */
  history?:Said[],/** A place in this message that the server looked up and TraVi has no hotel in. */notInData?:string,hasResults:boolean,places:Named[],hotels:Named[],cities:Named[]}
export type RoomWish={version:'room-v1',intent:'FIND'|'CANCEL_POLICY'|'UNKNOWN',city:string|null,near:string|null,hotels:string[],amenities:string[],
  missing:string[],/** A destination the guest names that is not in `cities`. */elsewhere:string|null,capVnd:number|null,capPer:'NIGHT'|'STAY',cheapest:boolean,cancellable:boolean,another:boolean,
  checkIn:string|null,checkOut:string|null,nights:number|null,guests:number|null,
  /** Read by the server from the guest's own words, never by the model. */
  area?:Area,facilities?:Facility[],stars?:Stars,band?:Band,/** A room whose name says it looks at the sea. */sea?:boolean,/** The lowest price asked for, in the unit of `capPer`. */floorVnd?:number,best?:boolean,freePrice?:boolean}
export type Stars={min:number,exact:boolean}
export type Area={nature:boolean,far:boolean}
export type RoomPort=(input:RoomAsk,signal:AbortSignal)=>Promise<unknown>
const alias={type:'string',maxLength:4},yes={type:'boolean'}
export const roomSchema=object({version:choice('room-v1'),intent:choice('FIND','CANCEL_POLICY','UNKNOWN'),city:or(alias),near:or(alias),hotels:list(alias,5),
  amenities:list(choice(...amenities),7),missing:list({type:'string',maxLength:40},6),elsewhere:or({type:'string',maxLength:40}),capVnd:or(int(1,2147483647)),capPer:choice('NIGHT','STAY'),
  cheapest:yes,cancellable:yes,another:yes,checkIn:or(date),checkOut:or(date),nights:or(int(0,366)),guests:or(int(1,20))})
/** Alias of the city centre, which every city has. */
export const centre='c0'

const known:[typeof amenities[number],string][]=[['wifi','wifi|wi-fi'],['desk','bàn làm việc|chỗ làm việc'],['double_bed','giường đôi|giường king|giường queen|giường double|giường lớn'],['single_bed','giường đơn|hai giường|2 giường'],
  ['large_window','cửa sổ'],['wood_material','nội thất gỗ|chất liệu gỗ|sàn gỗ'],['minimalist_style','tối giản']]
// Common wishes the catalog has no data for. Saying so is better than ignoring them.
const unknown=['ban công','bồn tắm','ăn sáng','bữa sáng','thú cưng','máy lạnh','điều hòa','bếp','view','hút thuốc','homestay','villa','biệt thự','resort','hostel','dorm','yên tĩnh','lãng mạn','cách âm']
export const unknownWishes=(text:string)=>unknown.filter(x=>x!=='view'&&says(text,x))
const near='gần|cạnh|sát|quanh|kế bên|xung quanh|cách',cities:Record<string,string>={'tp. ho chi minh':'sài gòn|tphcm|tp hcm|hồ chí minh','sa pa':'sapa'}
const other=/\b(?:thoi tiet|mua khong|so sanh|hay phong|bao gia|trang thai|da dat|ma dat|don dat|booking|lich trinh|nha hang|quan an)\b|\b(?:muon|hay|giup|cho) (?:\S+ )?huy (?:dat )?(?:phong|don)\b|\bhuy (?:dat phong|don)\b(?!.*(?:khong|the nao|sao))|\b(?:phong|khach san|ky nghi|ky luu tru|phuong an) (?:nay|do)\b/,prefer=/\buu tien phong\b/
const find=/\b(?:tim|goi y|de xuat)\b/,topic=/\b(?:phong|khach san|cho o|cho nghi|cho ngu|resort|homestay)\b/

/** Wishes about the surroundings, which the stored coordinates of hotels, natural sights and the city centre can answer. */
export function areaOf(text:string):Area{
  const q=canonical(text)
  return {nature:/\b(?:thien nhien|canh rung|rung thong|doi thong|doi che|gan (?:rung|nui|thac|suoi)|cay xanh|nhieu cay)\b/.test(q),
    far:/\b(?:xa|ngoai|tranh|khong (?:o )?gan|khong o) (?:khu )?(?:trung tam|pho)\b|\bngoai o\b/.test(q)&&!/\b(?:khong|dung|chang) (?:qua |o )?xa\b/.test(q)}
}
/** "5 sao" is that class only. "từ 4 sao", "4 sao trở lên" is that class and better. */
export function starsOf(text:string):Stars|undefined{
  const q=canonical(text),found=/\b([1-5]) ?sao\b/.exec(q)
  return found?{min:+found[1],exact:!/\b(?:tu|it nhat|toi thieu) [1-5] ?sao\b|\bsao (?:tro len|do len)\b/.test(q)}:undefined
}
/** Takes the surroundings out of what the model answered: they are not missing data, nor the centre or a place the guest never named. */
export function withArea(wish:RoomWish,{text,places}:RoomAsk):RoomWish{
  const area=areaOf(text),plain=normalize(text)
  if(!area.nature&&!area.far)return wish
  const place=places.find(p=>p.alias===wish.near),named=!!place&&parts(place.name).some(n=>plain.includes(n))
  return {...wish,area,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,near:named||wish.near===centre&&!area.far?wish.near:null,
    missing:wish.missing.filter(x=>{const a=areaOf(x);return !a.nature&&!a.far})}
}
const filler=/^(?:cho|minh|toi|em|anh|xem|tim|hien|thi|goi|y|dua|ra|muon|can|di|nhe|nha|a|voi|khong|nao|cac|nhung|mot|vai|it|khach|san|ks|hotel|phong|noi|cho|lua|chon|giup|duoc|co|la|ok|oke|hay|nhieu|hon|con|gi|ket|qua|danh|sach)$/
/** "thêm", "khách sạn khác", "còn nữa không": only asks for the next hotels and adds no new wish. "Thêm phòng" adds a room. */
export function moreText(text:string){
  const words=normalize(canonical(text)).replace(/[^a-z0-9 ]/g,' ').split(' ').filter(Boolean)
  return words.length<=10&&roomCount(text,1)===null&&words.some(w=>/^(?:them|khac|tiep|nua)$/.test(w))&&words.every(w=>/^(?:them|khac|tiep|theo|nua)$/.test(w)||filler.test(w))
}
/** Adds what the server reads itself, whatever model answered: facilities of the building and the surroundings. */
export function withWords(wish:RoomWish,ask:RoomAsk):RoomWish{
  if(ask.hasResults&&moreText(ask.text))return {...wish,intent:'FIND',another:true,missing:[],city:null,near:null,hotels:[]}
  if(ask.hasResults&&drops(ask.text)){const gone=dropped(ask.text).amenities;wish={...wish,intent:'FIND',amenities:wish.amenities.filter(x=>!gone.includes(x)),missing:wish.missing.filter(x=>!facilitiesOf(x).length&&!amenityText(x))}}
  if(wantsSea(ask.text)||ask.hasResults&&dropsSea(ask.text))wish={...wish,...(wantsSea(ask.text)?{sea:true}:{}),intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,missing:wish.missing.filter(x=>!wantsSea(x)&&!/^(?:view|bien)$/.test(normalize(x)))}
  const range=priceRange(ask.text)
  // "Trên 1 triệu" is no highest price, although a model may read it as one.
  if(range)wish={...wish,floorVnd:range.floor,capVnd:range.cap??(wish.capVnd===range.floor?null:wish.capVnd),intent:wish.intent==='UNKNOWN'?'FIND':wish.intent}
  if(freePrice(ask.text)||wantsBest(ask.text))wish={...wish,intent:'FIND',...(freePrice(ask.text)?{freePrice:true,capVnd:null}:{}),...(wantsBest(ask.text)?{best:true,cheapest:false}:{})}
  const absent=unknownWishes(ask.text)
  if(absent.length&&wish.intent==='UNKNOWN')wish={...wish,intent:'FIND'}
  const wishes=absent.filter(x=>!wish.missing.some(m=>normalize(m).includes(normalize(x))))
  if(wishes.length)wish={...wish,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,missing:[...wish.missing,...wishes].slice(0,6)}
  const facilities=facilitiesOf(ask.text),stars=starsOf(ask.text)
  if(stars)wish={...wish,stars,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,missing:wish.missing.filter(x=>!/\bsao\b/.test(normalize(x)))}
  const band=bandOf(ask.text)
  // A distance is measured from the place in the same message, or from the centre when it says so. Otherwise from the earlier one.
  if(band){
    const plain=normalize(ask.text),place=ask.places.find(p=>parts(p.name).some(n=>plain.includes(n))),lost=place?undefined:unknownFrom(ask.text)
    wish={...wish,...(lost?{}:{band}),intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,near:place?.alias??(/\btrung tam\b/.test(canonical(ask.text))?centre:null),
      missing:[...wish.missing.filter(x=>!bandOf(x)&&!/\b(?:khoang cach|trung tam)\b/.test(normalize(x))),...(lost&&!wish.missing.includes(lost)?[lost]:[])].slice(0,6)}
  }
  return withArea(facilities.length?{...wish,facilities,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,missing:wish.missing.filter(x=>!facilitiesOf(x).length)}:wish,ask)
}
/** Local stand-in for the model. It also decides which messages take this path. */
export function readRoom({text,today,places,hotels,cities:towns,current,hasResults}:RoomAsk):RoomWish{
  const q=canonical(text),plain=normalize(text),mention=(name:string)=>parts(name).some(n=>plain.includes(n))
  const town=towns.find(t=>t.name!==current.city&&t.name.split(' - ').some(n=>says(text,[n.toLowerCase(),cities[normalize(n)]].filter(Boolean).join('|'))))
  const place=places.find(p=>mention(p.name)),area=areaOf(text),centred=/\btrung tam\b/.test(q)&&!place&&!area.far
  const missing=unknown.filter(x=>says(text,x))
  if(/\bgan (?:toi|minh|day|em|anh)\b/.test(q))missing.push('vị trí hiện tại của bạn')
  const amount=/\d/.test(q)?money(q.replace(/(?:moi|mot|1|tren) dem|\/ ?dem/g,' ').replace(/\s+/g,' ')):null
  const cancel=says(text,'hủy|huỷ|hoàn tiền'),stay=stayOf(q,today),named=hotels.filter(h=>mention(h.name)).slice(0,5).map(h=>h.alias)
  const wish:RoomWish={version:'room-v1',intent:'FIND',city:town?.alias??null,near:place&&(says(text,near)||!named.length)?place.alias:centred?centre:null,hotels:named,
    amenities:known.filter(([,words])=>says(text,words)).map(([key])=>key),missing:missing.slice(0,6),elsewhere:unlistedPlace(text,towns.map(t=>t.name))??null,capVnd:amount,
    capPer:/\b(?:toan ky|ca ky|ca chuyen|tong cong|tong)\b/.test(q)?'STAY':'NIGHT',
    cheapest:/\bre (?:nhat|hon)\b|\bgia (?:thap|tot) nhat\b|\btiet kiem\b|\bbinh dan\b/.test(q),cancellable:cancel,
    another:/\b(?:phong|khach san|cho|noi) (?:nao )?khac\b/.test(q),checkIn:stay.checkIn,checkOut:stay.checkOut,nights:stay.nights,guests:stay.guests}
  const facility=facilitiesOf(text).length>0
  if(cancel&&!facility&&!find.test(q)&&!area.nature&&!area.far&&!wish.near&&!wish.amenities.length&&!wish.capVnd)wish.intent='CANCEL_POLICY'
  else if(!facility&&!area.nature&&!area.far&&!wish.city&&!wish.elsewhere&&!wish.near&&!named.length&&!wish.amenities.length&&!missing.length&&!wish.capVnd&&!wish.cheapest&&!(wish.another&&hasResults)&&
    !find.test(q)&&!/\b(?:khach san|phong|cho) nao\b|\bphu hop\b|\bhop voi\b/.test(q))wish.intent='UNKNOWN'
  return wish
}
/** "Có cái nào có bàn làm việc?" asks which rooms have it. The older rules would ask for the name of a room instead. */
export const amenitiesOf=(text:string)=>known.filter(([,words])=>says(text,words)).map(([key])=>key)
export const amenityText=(text:string)=>amenitiesOf(text).length>0
/** Earlier wishes this message takes back. */
const dropped=(text:string)=>({facilities:droppedFacilities(text),amenities:known.filter(([,words])=>takesBack(text,normalize(words))).map(([key])=>key as string)})
const drops=(text:string)=>{const x=dropped(text);return x.facilities.length+x.amenities.length>0}
/** With a real model, any wording about a stay is read by it. Weather, orders, comparisons and refusals keep their own path. */
export function freeText({text,history}:RoomAsk,roomNames:string[]){
  const q=afterAll(canonical(text)),stop=veto(q)
  // The old rules only knew Đà Lạt. Naming another city is no reason to turn a message away.
  // "Khách sạn đó" has an answer once something was suggested.
  const aside=history?.some(h=>h.travi)?q.replace(/\b(phong|khach san|phuong an) (?:nay|do)\b/g,'$1'):q
  return !other.test(aside)&&(!stop||stop.startsWith('Hiện mình chỉ hỗ trợ'))&&!roomNames.some(n=>q.includes(normalize(n)))&&!/^(?:tim|goi y) phong[.! ]*$/.test(q)&&!/\b(?:dat|giu|chot) phong\b/.test(q)
}
/** True when a message asks for rooms in a way the older keyword path would misread or ignore. */
export function roomText(ask:RoomAsk,wish:RoomWish,roomNames:string[]){
  const {nature,far}=areaOf(ask.text),area=nature||far||facilitiesOf(ask.text).length>0||!!starsOf(ask.text)||!!bandOf(ask.text)||wantsSea(ask.text)||ask.hasResults&&dropsSea(ask.text)||!!priceRange(ask.text)||wantsBest(ask.text)||freePrice(ask.text)
  const q=afterAll(canonical(ask.text)),stop=veto(q),about=topic.test(q)||!!wish.hotels.length
  if(other.test(q)||prefer.test(q)||stop&&!stop.startsWith('Hiện mình chỉ hỗ trợ')||roomNames.some(n=>q.includes(normalize(n))))return false
  // A short follow-up belongs to the previous suggestion.
  if(ask.hasResults&&moreText(ask.text))return true
  if(ask.hasResults&&(area||drops(ask.text)||wish.cheapest||wish.another||wish.near||wish.amenities.length||wish.missing.length||wish.capVnd||/^(?:tinh )?(?:theo )?(?:toan ky|ca ky|moi dem)[.! ]*$/.test(q)))return true
  if(!about)return false
  // The same request asked again after the search moved to another city.
  if(ask.current.city&&ask.current.city!=='Đà Lạt'&&normalize(ask.text).includes(normalize(ask.current.city.split(' - ')[0])))return true
  if(area||wish.intent==='CANCEL_POLICY'||wish.city||wish.elsewhere||wish.near||wish.hotels.length||wish.missing.length||wish.cancellable||/\bre nhat\b/.test(q))return true
  // Plain criteria such as guests, a budget or Wi-Fi keep the existing review-and-confirm path.
  if(find.test(q))return wish.amenities.some(a=>a!=='wifi'&&a!=='desk')
  return wish.amenities.length>0||/\b(?:khach san|phong|cho) nao\b|\bphu hop voi (?:minh|toi|em|anh)\b/.test(q)||
    wish.intent==='UNKNOWN'&&/\bkhong\b|\bgi\b|\bsao\b|\bbao nhieu\b|\bthe nao\b|\?/.test(q)&&!/\bdat phong|giu phong|chot phong|chi tiet|gia tang\b|\bthu \d/.test(q)
}
export type Gone={facilities:string[],amenities:string[],sea:boolean,near?:boolean,price?:boolean,stars?:boolean,/** This message says per night or per stay. */unit:boolean}
export const goneIn=(text:string):Gone=>({...dropped(text),sea:dropsSea(text),unit:/\b(?:toan ky|ca ky|moi dem)\b/.test(canonical(text))})
/** A follow-up keeps earlier wishes. New ones win. */
export function mergeWish(before:RoomWish,next:RoomWish,said:Gone|string):RoomWish{
  const gone=typeof said==='string'?goneIn(said):said,{unit}=gone,{band:_b,stars:_s,floorVnd:_f,...kept}=before
  const old:RoomWish={...before,...(gone.near?{...kept,near:null,stars:before.stars,floorVnd:before.floorVnd}:{}),...(gone.price?{capVnd:null,floorVnd:undefined}:{}),...(gone.stars?{stars:undefined}:{})}
  return {...next,intent:next.intent==='CANCEL_POLICY'?next.intent:'FIND',near:next.near??(next.area?.far&&old.near===centre?null:old.near),
    ...(next.area||old.area?{area:{nature:!!next.area?.nature||!!old.area?.nature,far:!!next.area?.far||!!old.area?.far&&next.near!==centre&&!next.band}}:{}),hotels:next.hotels.length?next.hotels:next.another?[]:old.hotels,
    ...(old.facilities||next.facilities?{facilities:[...new Set([...(old.facilities??[]).filter(x=>!gone.facilities.includes(x)),...next.facilities??[]])]}:{}),
    ...(next.band?{band:next.band}:old.band&&!next.near&&!next.area?.far?{band:old.band}:{}),
    ...(next.sea||old.sea&&!gone.sea?{sea:true}:{}),
    ...(next.stars||old.stars?{stars:next.stars??old.stars}:{}),
    amenities:[...new Set([...old.amenities,...next.amenities])].filter(x=>!gone.amenities.includes(x)),capVnd:next.freePrice||next.floorVnd&&!next.capVnd?null:next.capVnd??old.capVnd,capPer:next.capVnd||next.floorVnd||unit?next.capPer:old.capPer,
    ...(next.freePrice?{}:next.floorVnd??(next.capVnd?null:old.floorVnd)?{floorVnd:next.floorVnd??old.floorVnd}:{}),...(next.best||old.best&&!next.cheapest?{best:true}:{}),
    cheapest:next.cheapest||old.cheapest&&!next.best&&!next.freePrice,cancellable:next.cancellable||old.cancellable}
}
export const fixtureRoom:RoomPort=async input=>readRoom(input)
