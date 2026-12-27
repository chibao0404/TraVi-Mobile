import {canonical,normalize} from '../intent/language.js'
import type {Said} from './history.js'
import {roomCount} from './room-count.js'

// Everything the language model may read or decide for a trip. It sees aliases instead of ids and never sees
// prices, rooms or paid placements. A real provider replaces FixtureModel.trip and must return these shapes.
export const interests=['NATURE','CULTURE','ARCHITECTURE','SPIRITUAL','RELAX','SHOPPING'] as const
export type TripAsk={version:'trip-v1',today:string,text:string,current:{checkIn:string|null,checkOut:string|null,guests:number|null},
  history?:Said[],hasPlan:boolean,places:{alias:string,name:string,tags:string[],outdoor:boolean}[]}
export type TripWish={version:'trip-v1',intent:'PLAN'|'EDIT'|'OTHER',interests:string[],pace:'RELAXED'|'NORMAL'|'PACKED'|null,
  checkIn:string|null,checkOut:string|null,nights:number|null,guests:number|null,budgetVnd:number|null,budgetPer:'TRIP'|'PERSON',
  prefer:string[],avoid:string[],changeHotel:boolean}
export type TripFacts={version:'trip-final-v1',history?:Said[],text:string,pace:string,interests:string[],days:string[][]}
export type TripPort=(input:TripAsk|TripFacts,signal:AbortSignal)=>Promise<unknown>

export const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
export const choice=(...values:readonly string[])=>({type:'string',enum:values}),nil={type:'null'},or=(rule:unknown)=>({anyOf:[rule,nil]})
export const list=(items:unknown,maxItems:number)=>({type:'array',items,maxItems}),date={type:'string',format:'date'},int=(minimum:number,maximum:number)=>({type:'integer',minimum,maximum})
export const wishSchema=object({version:choice('trip-v1'),intent:choice('PLAN','EDIT','OTHER'),interests:list(choice(...interests),6),
  pace:or(choice('RELAXED','NORMAL','PACKED')),checkIn:or(date),checkOut:or(date),nights:or(int(0,366)),guests:or(int(1,20)),
  budgetVnd:or(int(1,2147483647)),budgetPer:choice('TRIP','PERSON'),prefer:list({type:'string',maxLength:4},40),avoid:list({type:'string',maxLength:4},40),changeHotel:{type:'boolean'}})
export const noteSchema=object({version:choice('trip-final-v1'),note:{type:'string',maxLength:280}})

const plans=/\b(?:lich trinh|len lich|di choi|choi (?:gi|dau)|di dau|tham quan|ke hoach (?:di|du lich|choi|chuyen))\b/
const rooms=/\b(?:tim phong|dat phong|bao gia|thoi tiet|booking|giu phong)\b/
const word=(list:string)=>new RegExp('(?<!\\p{L})(?:'+list+')(?!\\p{L})','u')
/** Tones matter: "đổi" is not "đồi" and "bỏ" is not "bố". Text typed without any tones falls back to plain letters. */
export function says(text:string,list:string){
  const t=text.normalize('NFC').toLowerCase()
  if(/[^\u0000-\u007f]/.test(t))return word(list.normalize('NFC')).test(t)
  return word(normalize(list)).test(t.replace(/\bbo me\b|\bdoi (?:che|thong)\b/g,' '))
}
const edits='muốn ăn|muốn ghé|bỏ|đổi|thay|thêm|bớt|không thích|không muốn|ưu tiên|chậm|chậm lại|thư giãn|nhẹ nhàng',drops='bỏ|không|đừng|trừ|tránh|đổi|thay'
/** Cheap routing before any model call. Plain room questions keep their existing path. */
export function tripText(text:string,hasPlan:boolean){
  const q=canonical(text)
  // Adding or removing rooms after a trip changes that trip.
  if(hasPlan&&roomCount(text,1)!==null&&/\b(?:them|tang|giam|bot|doi|con|so phong|chia|o)\b/.test(normalize(text))&&!/\b(?:tim|dat|huy|giu) (?:\S+ )?phong\b/.test(normalize(text)))return true
  if(/\b(?:khong|dung|khoi) (?:can |muon )?(?:len|tao|lap|lam) (?:lich|ke hoach)/.test(q))return false
  if(/\blich trinh\b|\blen lich\b/.test(q))return true
  return !rooms.test(q)&&(plans.test(q)||hasPlan&&says(text,edits)&&!/\b(?:ngan sach|so khach|gia)\b/.test(q))
}
const topics:[string,string][]=[['NATURE','thiên nhiên|thác|hồ|núi|rừng|đồi chè|đồi thông|cảnh đẹp|săn mây'],['CULTURE','văn hóa|văn hoá|lịch sử|bảo tàng'],
  ['ARCHITECTURE','kiến trúc|biệt thự|dinh|chụp ảnh|sống ảo'],['SPIRITUAL','tâm linh|chùa|nhà thờ|thiền viện'],['RELAX','thư giãn|nghỉ dưỡng|yên tĩnh|nhẹ nhàng'],['SHOPPING','mua sắm|chợ|đặc sản']]
const gentle=/ba me|bo me|cha me|ong ba|nguoi gia|lon tuoi|tre em|tre nho|con nho|em be/,steep=/^(?:thac|nui|doi)\b/
export const parts=(name:string)=>normalize(name).split(/[()]/).map(x=>x.trim()).map(x=>{const short=x.replace(/ da lat$/,'');return short.length>3?short:x}).filter(x=>x.length>3)
export function money(q:string){
  const m=[...q.matchAll(/(\d+(?:[.,]\d+)*)\s*(trieu|tr\b|k\b|vnd|dong|₫)(?:\s*(ruoi)\b)?/g)]
  if(m.length!==1||/moi dem|\/dem|mot dem|tren dem/.test(q))return null
  const [,digits,unit,half]=m[0],decimal=unit==='trieu'||unit==='tr'||unit==='k'
  const n=decimal?(Number(digits.replace(',','.'))+(half?.5:0))*(unit==='k'?1000:1000000):Number(digits.replace(/[.,]/g,''))
  return Number.isSafeInteger(n)&&n>0&&n<=2147483647?n:null
}
/** "10-12/1", "từ 10 đến 12/1" and "10-12 tháng 1" name two days of one month. "30-2/1" starts in the month before. */
const spelled=(q:string)=>q.replace(/\b(\d\d?) thang (\d\d?)\b/g,'$1/$2')
  .replace(/\b(\d\d?) ?(?:-|–|—|den|toi) ?(?:ngay )?(\d\d?)\/(\d\d?)(\/\d{4})?\b/g,(all,a,b,m,y='')=>+a===+b||+a<1||+a>31?all:+a<+b?a+'/'+m+y+' '+b+'/'+m+y:a+'/'+(+m===1?12:+m-1)+(y?'/'+(+y.slice(1)-Number(+m===1)):'')+' '+b+'/'+m+y)
/** Dates, nights and guests exactly as written. Shared by trips and room searches. */
export function stayOf(q:string,today:string){
  const dates=[...spelled(q).matchAll(/\b(\d\d?)\/(\d\d?)(?:\/(\d{4}))?\b/g)].map(([,d,m,y])=>{
    const at=(year:string)=>year+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')
    return y?at(y):at(today.slice(0,4))<today?at(String(+today.slice(0,4)+1)):at(today.slice(0,4))
  }).filter(d=>!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().startsWith(d))
  const night=q.match(/\b(\d{1,3}) dem\b/),day=q.match(/\b(\d{1,3}) ngay\b/),guests=q.match(/\b(\d+) (?:nguoi|khach)\b/)
  return {checkIn:dates[0]??null,checkOut:dates[1]??null,nights:dates.length>1?null:night?+night[1]:day?+day[1]-1:null,
    guests:guests&&+guests[1]>=1&&+guests[1]<=20?+guests[1]:null}
}
const split=(text:string)=>text.split(/[,.;]|(?<!\p{L})(?:nhưng|và|nhung|va)(?!\p{L})/iu)
/** The message without the clauses that turn something down. */
export const wantedText=(text:string)=>split(text).filter(clause=>!says(clause,drops)).join(', ')
/** What the message gives a model to work with. A date or a head count without such words is invented and dropped. */
export function spoken(text:string){
  const q=normalize(text),number=/\d|\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)\b/.test(q)
  return {number,date:number||/\b(?:mai|kia|tuan|thang|chu nhat|tet|le|giang sinh|noel)\b/.test(q),
    people:number||/\b(?:vo chong|gia dinh|bo me|cha me|cap doi|nguoi yeu|minh voi|minh va|tre em|tre nho|ong ba|ba me|be|chau)\b/.test(q)}
}
/** Local stand-in for the model. The assistant also uses it when a real model fails, so trips keep working. */
export function readTrip({text,today,current,hasPlan,places}:TripAsk):TripWish{
  const q=canonical(text)
  const prefer:string[]=[],avoid:string[]=[]
  // A place is unwanted when its own clause says so.
  const clauses=split(text)
  for(const clause of clauses)for(const p of places)if(parts(p.name).some(n=>normalize(clause).includes(n)))
    (says(clause,drops)?avoid:prefer).push(p.alias)
  // A named place is a request for that place, not a taste for everything like it.
  const names=places.flatMap(p=>[p.name,normalize(p.name)]).flatMap(n=>n.toLowerCase().split(/[()]/)).map(n=>n.trim()).filter(n=>n.length>3)
  const liked=names.reduce((left,n)=>left.replaceAll(n,' '),clauses.filter(clause=>!says(clause,drops)).join(',').normalize('NFC').toLowerCase())
  const calm=gentle.test(q)
  if(calm)for(const p of places)if(p.outdoor&&steep.test(normalize(p.name))&&!prefer.includes(p.alias))avoid.push(p.alias)
  return {version:'trip-v1',intent:hasPlan&&says(text,edits)&&!/\blich trinh moi\b|\b(?:len|tao|lap) lich\b/.test(q)?'EDIT':'PLAN',
    interests:topics.filter(([,list])=>says(liked,list)).map(([tag])=>tag),
    pace:calm||/thu gian|\bcham\b|thong tha|nhe nhang|\bbot\b/.test(q)?'RELAXED':/nhieu noi|nhieu diem|kin lich|tranh thu|them diem/.test(q)?'PACKED':null,
    ...stayOf(q,today),budgetVnd:money(q),budgetPer:/moi nguoi|\/nguoi|mot nguoi|1 nguoi/.test(q)?'PERSON':'TRIP',
    prefer:[...new Set(prefer)],avoid:[...new Set(avoid)],changeHotel:/\b(?:doi|thay|bo) (?:khach san|phong|cho o)\b|khach san khac/.test(q)}
}
export const fixtureTrip:TripPort=async input=>{
  if(input.version==='trip-v1')return readTrip(input)
  const calm=gentle.test(canonical(input.text))
  return {version:'trip-final-v1',note:calm?'Mình xếp ít điểm mỗi ngày và tránh nơi phải leo dốc để cả nhà đi thong thả.':
    input.pace==='RELAXED'?'Mình để nhiều khoảng nghỉ giữa các điểm để bạn đi thong thả.':
    input.interests.length?'Mình ưu tiên những nơi hợp sở thích và gần nhau để bớt thời gian di chuyển.':'Mình chọn những nơi được ghé nhiều và gần nhau.'}
}
/** Model prose may only describe the mood of the trip. Numbers, prices and promises come from the server. */
export const safeNote=(note:string)=>note.trim().length>0&&!/\d|https?:|[<>@₫$*_`]|\b(?:mien phi|giam gia|uu dai|re nhat|re hon|tiet kiem|chi phi|gia ca|gia phong|tot nhat|tai tro|da dat|giu phong|giu cho|con phong|het phong|xac nhan|cam ket|dam bao|trieu|nghin|dong)\b/.test(normalize(note))
