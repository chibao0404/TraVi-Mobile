import {valid} from '../model/json-schema.js'
import {normalize,veto} from './language.js'

const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const choice=(...values:string[])=>({type:'string',enum:values})
const str={type:'string'}
// A flat strict object keeps the provider wire compatible with the admission byte cap.
// Tag compatibility and evidence are checked again in authorize before any tool call.
const tags={
 GUESTS:['SET','KEEP'],VND:['EXACT','APPROX','GT','LT','KEEP'],UNIT:['NIGHT','TOTAL'],
 CURRENCY:['OTHER'],ARRIVAL:['SET'],DEPARTURE:['SET','UNKNOWN'],ORIGIN:['SET'],DESTINATION:['DALAT','OTHER'],
 SOFT:['DESK','WIFI','OTHER'],HARD:['DESK','WIFI','OTHER'],ATTRIBUTE:['DESK','WIFI','POLICY'],
 LIMIT:['SET'],SORT:['ASC'],REF:['CURRENT','PREVIOUS'],SECOND:['CURRENT','PREVIOUS'],
 DENY:['BOOK','SEARCH','COMPARE','CHANGE']
} as const
type Key=keyof typeof tags
type Field={[K in Key]:{key:K,tag:typeof tags[K][number],value:number,raw:string}}[Key]
const intents=['SEARCH','REFINE','COMPARE','ROOM_DETAILS','PRICE_PREVIEW','WEATHER','BOOKING_STATUS','BOOKING_PREVIEW','CLARIFY','NO_ACTION','GREETING','REFUSE'] as const
type Proposal={version:'intent-v4',intent:typeof intents[number],secondary:'NONE'|'WEATHER',uncertain:boolean,fields:Field[]}
export const intentSchema=object({
 version:choice('intent-v4'),
 intent:choice(...intents),
 secondary:choice('NONE','WEATHER'),uncertain:{type:'boolean'},
 fields:{type:'array',items:object({key:choice(...Object.keys(tags)),tag:choice(...new Set(Object.values(tags).flat())),value:{type:'integer'},raw:str})}
})
export const composeSchema=object({version:choice('compose-v3'),cards:{type:'array',items:object({alias:str,reason:choice('TOTAL','WIFI','DESK')})}})
export const max=2147483647
export type Binding='PREVIOUS'|'CURRENT'|'NONE'
export type Room={id:string,name:string}
const destination='Hiện mình chỉ hỗ trợ Đà Lạt. Bạn muốn tìm ở Đà Lạt không?'

// Evidence is a constraint on the proposed value, never a source of inferred slots.
export function verifiedDate(f:Field,today:string){
 const digits=String(f.value)
 if(digits.length!==8)return
 const iso=digits.slice(0,4)+'-'+digits.slice(4,6)+'-'+digits.slice(6)
 if(!valid({type:'string',format:'date'},iso)||iso<today)return
 const explicit=f.raw.match(/\b\d{4}-\d\d-\d\d\b/)
 if(explicit&&explicit[0]!==iso)return
 const literal=f.raw.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/)
 if(literal&&(+literal[1]!==+digits.slice(6)||+literal[2]!==+digits.slice(4,6)||literal[3]&&literal[3]!==digits.slice(0,4)))return
 return iso
}
// Verify only the submitted scalar span. Never derive intent, slots or edits here.
const digits=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín','mười']
const tokens=(s:string):string[]=>s.normalize('NFC').toLowerCase().match(/[\p{L}]+|\d+/gu)??[]
function wordEvidence(field:Field){
 const {key,value,tag,raw}=field
 if(!['GUESTS','LIMIT','VND'].includes(key)||tag==='KEEP')return true
 const words=tokens(raw)
 if(key==='VND'&&['đồng','vnd'].includes(words.at(-1)??''))words.pop()
 const values=words.filter(w=>digits.includes(w)).map(w=>digits.indexOf(w))
 if(key!=='VND'){
   const pair=words.includes('đôi')||words.includes('cặp')
   if(pair&&!values.length)return value===2
   if(values.length!==1)return false
   return value===values[0]*(pair?2:1)
 }
 // Compare decimal place contributions to the claimed VND. Unrecognized
 // compound amounts require clarification rather than guessing a ceiling.
 const scale=new Map([['triệu',1000000],['củ',1000000],['nghìn',1000],['ngàn',1000]])
 let remaining=value,previous=Infinity,quantity=0,seen=false
 for(const word of words){
   const n=digits.indexOf(word)
   if(n>=0){
     if(!n||quantity)return false
     quantity=n
   }else if(word==='trăm'&&quantity)quantity*=100
   else if(scale.has(word)){
     const power=scale.get(word)!
     if(!quantity||power>=previous)return false
     remaining-=quantity*power
     quantity=0;previous=power;seen=true
   }else if(word==='rưỡi'&&seen&&!quantity){
     remaining-=previous/2
     previous=0
   }else if(seen||quantity)return false
 }
 return seen&&quantity===0&&remaining===0
}
function numericEvidence(field:Field){
 const {key,value,raw}=field
 const literals=normalize(raw).match(/\d+(?:[.,]\d+)*/g)??[]
 if(!literals.length)return wordEvidence(field)
 if(key==='GUESTS'||key==='LIMIT')return literals.length===1&&Number(literals[0])===value&&
   !/\b(?:trieuu?|dong|vnd|nghin)\b|₫/.test(normalize(raw))
 if(key!=='VND')return true
 if(/\b(?:nguoi|khach|phong)\b/.test(normalize(raw)))return false
 if(value<100000&&!/(?:k\b|dong\b|vnd\b|₫|nghin\b|ngan\b)/.test(normalize(raw)))return false
 const [first="",tail]=literals
 if(literals.length>2||tail&&tail.length!==1)return false
 if(/^\d{1,3}(?:\.\d{3})+$/.test(first))return !tail&&Number(first.replaceAll('.',''))===value
 const n=Number(first.replace(',','.'))
 if(!Number.isFinite(n))return false
 const unit=normalize(raw)
 if(/\btrieuu?\b/.test(unit)){
   if(tail&&!Number.isInteger(n))return false
   return n*1000000+(tail?Number(tail)*100000:unit.includes('ruoi')?500000:0)===value
 }
 if(tail)return false
 return n*(/k\b|nghin|ngan\b(?! sach)/.test(unit)?1000:1)===value
}
// Check a proposed amount against a single bounded VND expression. Never infer a
// value, edit or intent. Keep the exact source slice for the normal evidence gate.
const quantity=String.raw`(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)`
const millions=String.raw`(?:\d+(?:[.,]\d{1,2})?|${quantity})\s*triệu(?:\s+(?:rưỡi|${quantity}\s+trăm\s+(?:nghìn|ngàn)))?`
const thousands=String.raw`(?:\d+|${quantity}\s+trăm)\s*(?:nghìn|ngàn|k)`
const whole=String.raw`\d{1,3}(?:\.\d{3})+|\d{6,10}|\d+(?=\s*(?:đồng|vnd|₫))`
const expression=new RegExp(String.raw`(?<![\p{L}\d.,])(?:${whole}|${millions}|${quantity}\s+củ(?:\s+rưỡi)?|${thousands})(?:\s*(?:đồng|vnd|₫))?(?![\p{L}\d]|[.,]\d)`,'giu')
export function monetarySpan(text:string,value:number){
 const hits=[...text.matchAll(expression)]
 if(hits.length!==1||!Number.isSafeInteger(value)||value<=0||value>max)return
 const [hit]=hits
 const raw=hit[0],before=text.slice(0,hit.index),after=text.slice(hit.index+raw.length)
 // Refuse partial matches inside a larger amount and unaccounted price markers.
 if(/(?:\d|triệu|nghìn|ngàn|củ|trăm|mươi|mười|rưỡi|lẻ|linh)\s*$/iu.test(before)||
    /(?<!\p{L})(?:triệu|nghìn|ngàn|củ|rưỡi|đồng|vnd|trăm)(?!\p{L})|\d+k\b|₫/iu.test(before+' '+after))return
 if(/\d+[.,]\d+\s*triệu\s+(?!đồng|vnd|₫)/iu.test(raw))return
 if(!evidence([{key:'VND',tag:'EXACT',value,raw}],text))return
 return {raw,before,after}
}


export type EvidenceFailure={key:Key,tag:Field['tag'],code:
 'DUPLICATE_KEY'|'EMPTY_SPAN'|'SPAN_LENGTH'|'SPAN_ABSENT'|'TAG_MISMATCH'|'OVERLAP'|
 'ATTRIBUTE_MISMATCH'|'UNIT_MISMATCH'|'INVALID_INTEGER'|'NUMERIC_MISMATCH'|
 'NONZERO_VALUE'|'MISSING_VALUE'|'OUT_OF_RANGE'}
export function evidence(fields:Field[],text:string,reject?:(failure:EvidenceFailure)=>void){
 const f:Partial<Record<Key,Field>>=Object.create(null)
 const spans:{start:number,end:number}[]=[]
 for(const field of fields){
   const {key,tag,raw,value}=field
   // Key and tag are closed enums validated by isProposal. Never log raw/value.
   const fail=(code:EvidenceFailure['code'])=>{reject?.({key,tag,code});return undefined}
   if(f[key])return fail('DUPLICATE_KEY')
   if(!raw.trim())return fail('EMPTY_SPAN')
   if(raw.length>100)return fail('SPAN_LENGTH')
   if(!text.includes(raw))return fail('SPAN_ABSENT')
   if(!(tags[key] as readonly string[]).includes(tag))return fail('TAG_MISMATCH')
   const start=text.indexOf(raw),end=start+raw.length
   if(spans.some(span=>span.start<end&&span.end>start))return fail('OVERLAP')
   spans.push({start,end})
   if(['SOFT','HARD','ATTRIBUTE'].includes(key)){
     const label=normalize(raw)
     if(label.includes('ban lam viec')&&tag!=='DESK'||/wi-?fi/.test(label)&&tag!=='WIFI')return fail('ATTRIBUTE_MISMATCH')
   }
   if(key==='UNIT'){
     const words=tokens(raw)
     const night=words.some(w=>['đêm','dem','tối','night'].includes(w))
     const total=words.some(w=>['kỳ','kì','ky','chuyến','chuyen','tổng','total'].includes(w))
     if(night===total||night!==(tag==='NIGHT'))return fail('UNIT_MISMATCH')
   }
   const numbered=['GUESTS','VND','ARRIVAL','DEPARTURE','LIMIT','REF','SECOND'].includes(key)
   if(!Number.isSafeInteger(value)||value<0||value>max)return fail('INVALID_INTEGER')
   if(!numericEvidence(field))return fail('NUMERIC_MISMATCH')
   if(!numbered||tag==='KEEP'||tag==='UNKNOWN'){if(value!==0)return fail('NONZERO_VALUE')}
   else if(!value&&key!=='REF')return fail('MISSING_VALUE')
   if(key==='GUESTS'&&value>20||key==='LIMIT'&&value>3)return fail('OUT_OF_RANGE')
   f[key]=field
 }
 return f
}
export function reference(ref:Field,rooms:Room[],source:Binding){
 if(ref.tag!==source||!ref.value||ref.value>rooms.length)return
 const room=rooms[ref.value-1],span=normalize(ref.raw)
 const named=rooms.filter(r=>span.includes(normalize(r.name)))
 if(named.length)return named.length===1&&named[0]===room?room.id:undefined
 const ordinal=span.match(/\b(?:thu|so) (\d+|nhat|hai|ba)\b/)
 if(ordinal)return (Number(ordinal[1])||['','nhat','hai','ba'].indexOf(ordinal[1]))===ref.value?room.id:undefined
 return rooms.length===1?room.id:undefined
}
export function isProposal(input:unknown):input is Proposal{
 return valid(intentSchema,input)
}

// Negative checks only. No tool, edit, amount or alias can originate here.
export function sourceSafety(text:string,proposal:Proposal,f:NonNullable<ReturnType<typeof evidence>>){
 const {intent,fields}=proposal
 const edit=intent==='SEARCH'||intent==='REFINE'
 const q=normalize(text).replace(/\s+/g,' ')
 if(f.DESTINATION&&(f.DESTINATION.tag!=='DALAT'||!['da lat','o da lat','tai da lat'].includes(normalize(f.DESTINATION.raw))))return {stop:destination}
 // Only a distinct grounded origin may be excluded from the destination veto.
 let locationText=text
 if(f.ORIGIN){
   const origin=normalize(f.ORIGIN.raw)
   if(!f.DESTINATION||!origin||origin.includes('da lat')||!q.includes('tu '+origin)||q.indexOf(origin)>q.indexOf('da lat')||
      !/^[a-z]+(?: [a-z]+){0,3}$/.test(origin))return {stop:destination}
   locationText=text.replace(f.ORIGIN.raw,'')
 }
 const blocked=veto(q,locationText)
 if(blocked)return {stop:blocked}
 if((edit||intent==='COMPARE')&&/\b(?:hoc|day (?:toi|minh|anh|em|hoc)|luyen tap|sang tac|viet bai|giai bai|dich van ban|mua ve)\b/.test(q)&&
    !/\b(?:phong|khach san|luu tru|cho nghi|qua dem)\b/.test(q))return {refuse:true}
 const outside=/nha hang|quan an|lich trinh|diem tham quan/
 const mixed=outside.test(q)
 if(mixed&&(!edit||!q.split(/[,;]|\b(?:va|roi|nhung|kem)\b/).some(x=>!outside.test(x)&&/\b(?:phong|luu tru|cho nghi)\b/.test(x))))return {refuse:true}
 if(/lap trinh|viet code|bat buoc|phai co|ho boi|be boi|ban cong|tuan sau|ngay mai|hom nay|usd|eur|[$€£]|tu \d+ (?:den|toi) \d+/.test(q)||f.HARD||f.CURRENCY)return {conflict:true}
 const withoutIso=q.replace(/\b\d{4}-\d\d-\d\d\b/g,' ')
 if(/(?:doi|chuyen) (?:noi|dia diem|diem den)|\d+\s*[-–]\s*\d+|\d+[.,]\d+ (khach|nguoi)|tung dem|vuot|khong qua/.test(withoutIso))return {conflict:true}
 if(/\b(dung|khong(?: can| muon)?|khoi) so sanh\b/.test(q)||/khong can|khong muon/.test(q)&&f.DENY?.tag!=='BOOK')return {conflict:true}
 if(!edit&&(f.GUESTS||f.VND||f.UNIT||f.ARRIVAL||f.DEPARTURE||f.SORT))return {conflict:true}
 // Unaccounted numbers and currency markers cannot silently disappear.
 let rest=text
 for(const field of fields)if(['GUESTS','VND','ARRIVAL','DEPARTURE','LIMIT','REF','SECOND'].includes(field.key))rest=rest.replace(field.raw,' ')
 if(/\d|trieuu?\b|dong\b|₫|nghin\b/.test(normalize(rest)))return {conflict:true}
 if(f.VND&&/(?:^|\s)(?:mười|mươi|trăm|rưỡi|linh|lẻ)(?!\p{L})/iu.test(rest))return {conflict:true}
 if(edit&&f.VND&&!f.SOFT&&/\b(ban lam viec|wi-?fi)\b/.test(q))return {conflict:true}
 if(f.SOFT&&/\b(khong|dung|khoi)\b/.test(normalize(text.slice(0,text.indexOf(f.SOFT.raw))).replace(/\b(?:dung|khong|chua|khoi) (?:dat phong|book|giu phong)\b/g,' ')))return {conflict:true}
 if(f.GUESTS&&/(?<!\p{L})(?:trẻ|nhỏ|con)(?!\p{L})/iu.test(rest))return {stop:'Bạn xác nhận tổng số khách nhé.'}
 return {mixed}
}
