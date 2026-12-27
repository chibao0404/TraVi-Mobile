import {facilitiesOf,type Facility} from './facilities.js'
import {canonical,normalize,veto} from '../intent/language.js'
import {choice,date,int,list,money,object,or,parts,says,stayOf} from './trip-reader.js'

// Step 1 of a room search: turn one message into wishes. Nothing is searched here.
// A real model replaces FixtureModel.room. It sees names and aliases only, never prices, profiles or paid hotels.
export const amenities=['wifi','desk','double_bed','single_bed','large_window','wood_material','minimalist_style'] as const
type Named={alias:string,name:string}
export type RoomAsk={version:'room-v1',today:string,text:string,current:{city:string,checkIn:string|null,checkOut:string|null,guests:number|null},
  hasResults:boolean,places:Named[],hotels:Named[],cities:Named[]}
export type RoomWish={version:'room-v1',intent:'FIND'|'CANCEL_POLICY'|'UNKNOWN',city:string|null,near:string|null,hotels:string[],amenities:string[],
  missing:string[],capVnd:number|null,capPer:'NIGHT'|'STAY',cheapest:boolean,cancellable:boolean,another:boolean,
  checkIn:string|null,checkOut:string|null,nights:number|null,guests:number|null,
  /** Read by the server from the guest's own words, never by the model. */
  area?:Area,facilities?:Facility[]}
export type Area={nature:boolean,far:boolean}
export type RoomPort=(input:RoomAsk,signal:AbortSignal)=>Promise<unknown>
const alias={type:'string',maxLength:4},yes={type:'boolean'}
export const roomSchema=object({version:choice('room-v1'),intent:choice('FIND','CANCEL_POLICY','UNKNOWN'),city:or(alias),near:or(alias),hotels:list(alias,5),
  amenities:list(choice(...amenities),7),missing:list({type:'string',maxLength:40},6),capVnd:or(int(1,2147483647)),capPer:choice('NIGHT','STAY'),
  cheapest:yes,cancellable:yes,another:yes,checkIn:or(date),checkOut:or(date),nights:or(int(0,366)),guests:or(int(1,20))})
/** Alias of the city centre, which every city has. */
export const centre='c0'

const known:[typeof amenities[number],string][]=[['wifi','wifi|wi-fi'],['desk','bàn làm việc|chỗ làm việc'],['double_bed','giường đôi|giường king|giường queen|giường double|giường lớn'],['single_bed','giường đơn|hai giường|2 giường'],
  ['large_window','cửa sổ'],['wood_material','nội thất gỗ|chất liệu gỗ|sàn gỗ'],['minimalist_style','tối giản']]
// Common wishes the catalog has no data for. Saying so is better than ignoring them.
const unknown=['ban công','bồn tắm','ăn sáng','bữa sáng','thú cưng','máy lạnh','điều hòa','bếp','view','hút thuốc']
const near='gần|cạnh|sát|quanh|kế bên|xung quanh|cách',cities:Record<string,string>={'tp. ho chi minh':'sài gòn|tphcm|tp hcm|hồ chí minh','sa pa':'sapa'}
const other=/\b(?:thoi tiet|mua khong|so sanh|hay phong|bao gia|trang thai|da dat|ma dat|don dat|booking|lich trinh|nha hang|quan an)\b|\b(?:muon|hay|giup|cho) (?:\S+ )?huy (?:dat )?(?:phong|don)\b|\bhuy (?:dat phong|don)\b(?!.*(?:khong|the nao|sao))|\b(?:phong|khach san|ky nghi|ky luu tru|phuong an) (?:nay|do)\b|\buu tien phong\b/
const find=/\b(?:tim|goi y|de xuat)\b/,topic=/\b(?:phong|khach san|cho o|cho nghi|cho ngu|resort|homestay)\b/

/** Wishes about the surroundings, which the stored coordinates of hotels, natural sights and the city centre can answer. */
export function areaOf(text:string):Area{
  const q=canonical(text)
  return {nature:/\b(?:thien nhien|canh rung|rung thong|doi thong|doi che|gan (?:rung|nui|thac|suoi)|cay xanh|nhieu cay)\b/.test(q),
    far:/\b(?:xa|ngoai|tranh|khong (?:o )?gan|khong o) (?:khu )?(?:trung tam|pho)\b|\bngoai o\b/.test(q)&&!/\b(?:khong|dung|chang) (?:qua |o )?xa\b/.test(q)}
}
/** Takes the surroundings out of what the model answered: they are not missing data, nor the centre or a place the guest never named. */
export function withArea(wish:RoomWish,{text,places}:RoomAsk):RoomWish{
  const area=areaOf(text),plain=normalize(text)
  if(!area.nature&&!area.far)return wish
  const place=places.find(p=>p.alias===wish.near),named=!!place&&parts(place.name).some(n=>plain.includes(n))
  return {...wish,area,intent:wish.intent==='UNKNOWN'?'FIND':wish.intent,near:named||wish.near===centre&&!area.far?wish.near:null,
    missing:wish.missing.filter(x=>{const a=areaOf(x);return !a.nature&&!a.far})}
}
/** Adds what the server reads itself, whatever model answered: facilities of the building and the surroundings. */
export function withWords(wish:RoomWish,ask:RoomAsk):RoomWish{
  const facilities=facilitiesOf(ask.text)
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
    amenities:known.filter(([,words])=>says(text,words)).map(([key])=>key),missing:missing.slice(0,6),capVnd:amount,
    capPer:/\b(?:toan ky|ca ky|ca chuyen|tong cong|tong)\b/.test(q)?'STAY':'NIGHT',
    cheapest:/\bre (?:nhat|hon)\b|\bgia (?:thap|tot) nhat\b|\btiet kiem\b|\bbinh dan\b/.test(q),cancellable:cancel,
    another:/\b(?:phong|khach san|cho|noi) (?:nao )?khac\b/.test(q),checkIn:stay.checkIn,checkOut:stay.checkOut,nights:stay.nights,guests:stay.guests}
  const facility=facilitiesOf(text).length>0
  if(cancel&&!facility&&!find.test(q)&&!area.nature&&!area.far&&!wish.near&&!wish.amenities.length&&!wish.capVnd)wish.intent='CANCEL_POLICY'
  else if(!facility&&!area.nature&&!area.far&&!wish.city&&!wish.near&&!named.length&&!wish.amenities.length&&!missing.length&&!wish.capVnd&&!wish.cheapest&&!(wish.another&&hasResults)&&
    !find.test(q)&&!/\b(?:khach san|phong|cho) nao\b|\bphu hop\b|\bhop voi\b/.test(q))wish.intent='UNKNOWN'
  return wish
}
/** With a real model, any wording about a stay is read by it. Weather, orders, comparisons and refusals keep their own path. */
export function freeText({text}:RoomAsk,roomNames:string[]){
  const q=canonical(text),stop=veto(q)
  // The old rules only knew Đà Lạt. Naming another city is no reason to turn a message away.
  return !other.test(q)&&(!stop||stop.startsWith('Hiện mình chỉ hỗ trợ'))&&!roomNames.some(n=>q.includes(normalize(n)))&&!/^(?:tim|goi y) phong[.! ]*$/.test(q)&&!/\b(?:dat|giu|chot) phong\b/.test(q)
}
/** True when a message asks for rooms in a way the older keyword path would misread or ignore. */
export function roomText(ask:RoomAsk,wish:RoomWish,roomNames:string[]){
  const {nature,far}=areaOf(ask.text),area=nature||far||facilitiesOf(ask.text).length>0
  const q=canonical(ask.text),stop=veto(q),about=topic.test(q)||!!wish.hotels.length
  if(other.test(q)||stop&&!stop.startsWith('Hiện mình chỉ hỗ trợ')||roomNames.some(n=>q.includes(normalize(n))))return false
  // A short follow-up belongs to the previous suggestion.
  if(ask.hasResults&&(area||wish.cheapest||wish.another||wish.near||wish.amenities.length||wish.missing.length||wish.capVnd||/^(?:tinh )?(?:theo )?(?:toan ky|ca ky|moi dem)[.! ]*$/.test(q)))return true
  if(!about)return false
  // The same request asked again after the search moved to another city.
  if(ask.current.city&&ask.current.city!=='Đà Lạt'&&normalize(ask.text).includes(normalize(ask.current.city.split(' - ')[0])))return true
  if(area||wish.intent==='CANCEL_POLICY'||wish.city||wish.near||wish.hotels.length||wish.missing.length||wish.cancellable||/\bre nhat\b/.test(q))return true
  // Plain criteria such as guests, a budget or Wi-Fi keep the existing review-and-confirm path.
  if(find.test(q))return wish.amenities.some(a=>a!=='wifi'&&a!=='desk')
  return wish.amenities.length>0||/\b(?:khach san|phong|cho) nao\b|\bphu hop voi (?:minh|toi|em|anh)\b/.test(q)||
    wish.intent==='UNKNOWN'&&/\bkhong\b|\bgi\b|\bsao\b|\bbao nhieu\b|\bthe nao\b|\?/.test(q)&&!/\bdat phong|giu phong|chot phong|chi tiet|gia tang\b|\bthu \d/.test(q)
}
/** A follow-up keeps earlier wishes. New ones win. */
export function mergeWish(old:RoomWish,next:RoomWish,text:string):RoomWish{
  const unit=/\b(?:toan ky|ca ky|moi dem)\b/.test(canonical(text))
  return {...next,intent:next.intent==='CANCEL_POLICY'?next.intent:'FIND',near:next.near??(next.area?.far&&old.near===centre?null:old.near),
    ...(next.area||old.area?{area:{nature:!!next.area?.nature||!!old.area?.nature,far:!!next.area?.far||!!old.area?.far&&next.near!==centre}}:{}),hotels:next.hotels.length?next.hotels:next.another?[]:old.hotels,
    ...(old.facilities||next.facilities?{facilities:[...new Set([...old.facilities??[],...next.facilities??[]])]}:{}),
    amenities:[...new Set([...old.amenities,...next.amenities])],capVnd:next.capVnd??old.capVnd,capPer:next.capVnd||unit?next.capPer:old.capPer,
    cheapest:next.cheapest||old.cheapest,cancellable:next.cancellable||old.cancellable}
}
export const fixtureRoom:RoomPort=async input=>readRoom(input)
