import {evidence,max,monetarySpan,type Room} from '../intent/intent-contract.js'
import {authorize,guardDecision,privateText} from '../intent/intent.js'
import {normalize,veto} from '../intent/language.js'
import {plan} from '../intent/policy.js'
import {lodging} from '../intent/search-intent.js'
import {valid} from '../model/json-schema.js'
import {actionSchema as schema} from './action-wire.js'

type Field=Parameters<typeof evidence>[0][number]
type Action={action:string,guests:number,amountVnd:number,unit:'TOTAL'|'NIGHT'|'NONE',preference:string,rooms:string[],guestText:string,amountText:string,unitText:string,preferenceText:string,refText:string}
type Binding={owner:string,contextId:string,revision:number,scope:string,expires:number}
type Visible=Room & {alias:string}
type Server={actor:string,activeTurn:string,now:number,today:string,context:Binding & {
 destination:string,guests:number,budgetTotalVnd:number,checkIn:string,checkOut:string,preferences:{attribute:string,value:boolean}[],
 mandatory:string[],sort:string,pending?:boolean,bookingId?:string,stayId?:string},
 turn:Binding & {id:string,cancelled:boolean},display?:Binding & {rooms:Visible[]},allowed:Set<string>}
type Draft={amountVnd?:number,unit?:'NIGHT'|'TOTAL',guests?:number,budgetTotalVnd?:number,preference?:string,preferenceSource?:string}
type Outcome={unitReview?:boolean,status:string,reason?:string,question?:string,summary?:string,draft?:Draft,tool?:string,revision?:number,ignored?:string[],pair?:string[],criteria?:unknown}
const field=(key:Field['key'],tag:string,raw:string,value=0)=>({key,tag,raw,value} as Field)
const words='không một hai ba bốn năm sáu bảy tám chín mười'.split(' ')
const countPattern=/(?<![\p{L}\d])(\d+|không|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(?:người|khách(?!\s+sạn)|đứa|thành viên)(?!\p{L})/giu
const amenities={DESK:/\bban (?:lam viec|viet)\b/g,WIFI:/\b(?:wi[ -]?fi|mang khong day)\b/g}
const questions:Record<string,string>={
 GUESTS:'Kỳ này có tất cả bao nhiêu khách?',DATES:'Bạn xác nhận ngày nhận và trả phòng nhé.',
 AMOUNT:'Bạn muốn dành bao nhiêu tiền cho phòng?',UNIT:'Mức tiền này tính mỗi đêm hay toàn kỳ?',
 PREFERENCE:'Bạn muốn ưu tiên tiện nghi nào?',PREFERENCE_STRENGTH:'Tiện nghi này là ưu tiên hay điều kiện bắt buộc?',
 ROOMS:'Bạn muốn xem những phòng nào?',REFERENCE:'Bạn muốn so sánh hai phòng nào?',
 DISPLAY:'Bạn chọn lại hai phòng trong kết quả hiện tại nhé.',PENDING_CHANGE:'Bạn muốn xử lý đề xuất đang chờ thế nào?',
 OVERFLOW:'Tổng tiền vượt giới hạn. Bạn chọn mức ngân sách khác nhé.',
 DOMAIN_OR_CONSTRAINT:'Bạn kiểm tra lại điểm đến và điều kiện tìm phòng nhé.'
}
const ask=(reason:string,draft:Draft={})=>({status:'NEEDS_INPUT',reason,draft,question:questions[reason]??
 (/BUDGET|TOTAL/.test(reason)?'Bạn xác nhận ngân sách và đơn vị tính nhé.':'Bạn muốn làm rõ tiêu chí nào?')})
const denied=(reason:string)=>({status:'DENIED',reason})
const bounded=(v:number,cap:number)=>Number.isSafeInteger(v)&&v>0&&v<=cap
const date=(v:unknown)=>valid({type:'string',format:'date'},v)
export const actionContentBytes=8192
type DecodeCode='CONTENT_TYPE'|'CONTENT_BYTE_LIMIT'|'JSON_PARSE'|'DUPLICATE_KEY'|'UNKNOWN_KEY'|'MISSING_KEY'|
 'WIRE_SCHEMA_INVALID'|'GUESTS_RANGE'|'AMOUNT_RANGE'|'ROOM_COUNT'|'EVIDENCE_LENGTH'|'EVIDENCE_CONTROL_CHARACTER'
export function decodeAction(raw:unknown,report?:(code:DecodeCode,field?:string)=>void):Action|undefined{
 const reject=(code:DecodeCode,field?:string)=>{
  report?.(code,field&&Object.hasOwn(schema.properties,field)?field:undefined)
  return undefined
 }
 if(typeof raw!=='string')return reject('CONTENT_TYPE')
 if(Buffer.byteLength(raw)>actionContentBytes)return reject('CONTENT_BYTE_LIMIT')
 let x
 try{x=JSON.parse(raw)}catch{return reject('JSON_PARSE')}
 if(!x||typeof x!=='object'||Array.isArray(x))return reject('WIRE_SCHEMA_INVALID')
 // The flat contract has no nested objects. JSON.parse alone loses duplicate keys.
 const keys=new Set<string>()
 for(const token of raw.matchAll(/("(?:[^"\\]|\\.)*")\s*:/g)){
  const key=JSON.parse(token[1])
  if(!Object.hasOwn(schema.properties,key))return reject('UNKNOWN_KEY')
  if(keys.has(key))return reject('DUPLICATE_KEY',key)
  keys.add(key)
 }
 for(const key of schema.required)if(!keys.has(key))return reject('MISSING_KEY',key)
 if(!valid(schema,x))return reject('WIRE_SCHEMA_INVALID')
 if(x.guests<0||x.guests>20)return reject('GUESTS_RANGE','guests')
 if(x.amountVnd<0||x.amountVnd>max)return reject('AMOUNT_RANGE','amountVnd')
 if(x.rooms.length>2)return reject('ROOM_COUNT','rooms')
 for(const [key,v] of Object.entries(x)){
  if(!key.endsWith('Text'))continue
  if(typeof v==='string'&&v.length>100)return reject('EVIDENCE_LENGTH',key)
  if(/[\u0000-\u001f]/.test(String(v)))return reject('EVIDENCE_CONTROL_CHARACTER',key)
 }
 return x
}
const withoutBooking=(q:string)=>q.replace(/\b(?:dung|khong|chua|khoi) (?:dat phong|book|giu phong)\b/g,' ')
// A guard can veto a proposed value; it never supplies a new intent or value.
function negated(prefix:string){
 // A completed object bounds the scope. Punctuation alone is not a boundary.
 const local=withoutBooking(normalize(prefix)).split(/\b(?:nhung|tuy nhien|ban lam viec|ban viet|wi[ -]?fi|mang khong day|moi dem|toan ky)\b/).at(-1)??''
 return /\b(?:khong|dung|khoi|chua)\b/.test(local)
}
type Diagnostics={amount:'AMOUNT_MISSING'|'SPAN_EMPTY'|'SPAN_NOT_LITERAL'|'VALUE_UNSUPPORTED'|'LITERAL',
 verified:boolean,value:'UNVERIFIED'|'VALUE_UNSUPPORTED'|'SUPPORTED',unit:'MISSING'|'INVALID'|'VERIFIED',preference:'NONE'|'INVALID'|'VERIFIED',issues:string[]}
function timeUnit(x:Action,text:string):Diagnostics['unit']{
 if(x.unit==='NONE'||!x.unitText.trim())return 'MISSING'
 const matches=[...text.matchAll(/(?<!\p{L})(?:(?:mỗi|một|từng|cho mỗi)\s+(?:đêm|tối)|(?:toàn|cả)\s+(?:kỳ|kì|chuyến)|tổng|night|total)(?!\p{L})|\/\s*(?:đêm|tối|night)(?!\p{L})/giu)]
 if(matches.length!==1||!matches[0][0].includes(x.unitText.trim())||!evidence([field('UNIT',x.unit,x.unitText)],text))return 'INVALID'
 return evidence([field('UNIT',x.unit,matches[0][0])],text)?'VERIFIED':'INVALID'
}
function spendingScope(x:Action,text:string,diag:Diagnostics){
 const {amountVnd}=x
 const q=normalize(text).replaceAll('wi-fi','wifi')
 if(/\b(hoac|den muc|duoi|tren|hon|am|khong qua|toi da|toi thieu|it nhat|nhieu nhat|gia cu|muc cu|ngan sach cu|truoc day|moi nguoi|moi khach|an uong|dua don|ve may bay|tien xe|phu phi|tien coc|gioi han)\b|[-–−<>≤≥]/.test(q))return 'BUDGET_CONFLICT'
 const span=monetarySpan(text,amountVnd)
 if(!span){
  diag.value='VALUE_UNSUPPORTED'
  if(diag.amount==='LITERAL')diag.amount='VALUE_UNSUPPORTED'
  return 'AMOUNT'
 }
 diag.value='SUPPORTED'
 const {before,after,raw}=span
 if(negated(before)||/\b(khong|dung|khoi|chua|tru|ngoai|toi da)\b/.test(normalize(after).replace(/\bduoc khong[?!.]*$/,'')))return 'BUDGET_CONFLICT'
 const budgetAnchor=/\b(?:ngan sach|gia phong|muc chi|tien phong|chi phi luu tru)(?: (?:phong|luu tru|cua (?:toi|minh|anh|em)|cho (?:\d+|\w+) (?:khach|nguoi)|len|xuong|la|khoang|tam|xap xi))*$/.test(normalize(before))
 // Generic modifiers alone cannot establish a room budget after another object.
 const prefix=normalize(before)
 if(!budgetAnchor&&prefix&&!/^(?:doi len|nang len|tang len|toi co|toi muon|muc gia|tam|khoang)$/.test(prefix)&&
    !/\bphong(?: (?:tam|khoang))?$/.test(prefix))return 'BUDGET_CONFLICT'
 const tail=normalize(after).replace(/(?:^|\s)nhe[.?!]*$/,'').replace(/^(?:\/\s*|(?:moi|mot|tung|cho moi) )(?:dem|toi|night)\b|^(?:(?:toan|ca) (?:ky|chuyen)|total|night)\b/,'').trim()
 const rest=tail.replace(/^[,;]?\s*(?:va )?(?:uu tien|mong co|thich) (?:phong )?(?:co )?(?:ban lam viec|ban viet|wi-?fi|mang khong day)(?=[.?!]*$)/,'')
 if(!/^(?:cho ky nay|trong ky nay|duoc khong)?[.?!]*$/.test(rest))return 'BUDGET_CONFLICT'
 return {raw,after,budgetAnchor}
}
function price(x:Action,text:string,diag:Diagnostics,recover=false){
 const scope=spendingScope(x,text,diag)
 if(typeof scope==='string')return scope
 const {raw,after,budgetAnchor}=scope
 const {amountText:a,unitText:u,unit,amountVnd}=x
 const q=normalize(text)
 // A quoted price alone is not authorization to propose a different budget.
 if(recover&&!/\b(?:ngan sach|muc chi|tien phong|chi phi luu tru|doi len|nang len|tang len)\b/.test(q))return 'BUDGET'
 if(diag.unit!=='VERIFIED'){
  if(diag.unit==='INVALID'&&text.includes(u)&&!u.includes(raw)&&evidence([field('UNIT',unit,u)],text))return 'BUDGET_CONFLICT'
  return 'UNIT'
 }
 // A normalized or missing span needs a positive room-budget anchor. A
 // contradictory scalar supplied as evidence must never be silently replaced.
 if(diag.amount!=='LITERAL'){
  if(!budgetAnchor)return 'AMOUNT'
  if(a.trim()){
   const supplied=monetarySpan(a,amountVnd)
   if(!supplied||supplied.before.trim()||supplied.after.trim()){
    diag.issues.push('SPAN_CONFLICT')
    return 'AMOUNT'
   }
  }
 }else if(!a.includes(raw)&&!(raw.includes(a)&&evidence([field('VND','EXACT',a,amountVnd)],text))){
  diag.amount='VALUE_UNSUPPORTED'
  return 'AMOUNT'
 }
 if(!/^\s*(?:\/\s*(?:đêm|tối|night)|(?:mỗi|một|cho mỗi)\s+(?:đêm|tối)|(?:toàn|cả)\s+(?:kỳ|kì|chuyến)|total|night)(?!\p{L})/iu.test(after))return 'UNIT'
 const fields=[field('VND',/\b(khoang|tam|xap xi)\b/.test(q)?'APPROX':'EXACT',raw,amountVnd),field('UNIT',unit,u)]
 if(!evidence(fields,text))return 'AMOUNT'
 diag.verified=true
 return fields
}

function preference(x:Action,text:string){
 const q=normalize(text)
 const matches=Object.entries(amenities).flatMap(([tag,re])=>Array.from(q.matchAll(re),m=>({tag,raw:text.slice(m.index,m.index+m[0].length)})))
 if(!matches.length&&x.preference==='NONE')return /\b(uu tien|bat buoc|can co|mong co)\b/.test(q)?'PREFERENCE':undefined
 if(matches.length!==1||matches[0].tag!==x.preference)return 'PREFERENCE'
 const {tag,raw}=matches[0]
 // Bind the preference cue to the attribute, not a different object in the same request.
 const left=normalize(text.slice(0,text.indexOf(raw)))
 const right=normalize(text.slice(text.indexOf(raw)+raw.length))
 const cue=/\b(?:uu tien|mong co|thich|neu co)\b(?:\s+(?:phong|co|noi|cho|nghi|khach san))*$/
 if(!cue.test(left)&&!/^cang tot\b/.test(right)||
    /\b(?:khong|dung|khoi|bo|tru|bat buoc|phai|nhat thiet|chi nhan|chi lay|can)\b/.test(withoutBooking(left))||
    /\b(?:hoac|bat buoc|nhat thiet)\b/.test(right))return 'PREFERENCE_STRENGTH'
 return {proof:field('SOFT',tag,raw),source:x.preferenceText.includes(raw)&&text.includes(x.preferenceText)?'MODEL_VERIFIED':'SERVER'}
}
function reference(x:Action,text:string,rooms:Visible[]){
 const {refText:span,rooms:ids}=x
 if(ids.length!==2||new Set(ids).size!==2||!span.trim()||!text.includes(span)||!rooms.every((r,i)=>r.alias==='r'+(i+1)))return
 const whole=normalize(text.replace(/(?<!\p{L})hãy(?!\p{L})/giu,' '))
 if(/\b(?:phong (?:thu|so|khac)|hoac|hay|thu (?:nhat|hai|ba))\b/.test(whole))return
 const selected=ids.map(a=>rooms.find(r=>r.alias===a))
 if(!selected.every((r):r is Visible=>!!r))return
 const named=rooms.filter(r=>normalize(text).includes(normalize(r.name)))
 if(named.length){
  if(named.length!==2||!selected.every(r=>named.includes(r)&&normalize(span).includes(normalize(r.name))))return
  return selected.map((r,i)=>field(i?'SECOND':'REF','CURRENT',span.slice(normalize(span).indexOf(normalize(r.name)),normalize(span).indexOf(normalize(r.name))+r.name.length),rooms.indexOf(r)+1))
 }
 if(rooms.length!==2||!/\b(?:hai|2|ca hai) (?:phong|phuong an)(?: vua| nay| do| tren| da| truoc)\b/.test(normalize(span)))return
 return [field('REF','CURRENT',span)]
}
// server is an authenticated, current server snapshot; no identity comes from model JSON.
type Resolution={
 requestedAction:string,conflict:boolean,verifiedFields:string[],issues:string[],
 resolution:'NOT_VALIDATED'|'NO_CHANGE'|'VALIDATION_FAILED'|'POLICY_BLOCKED'|'CONFIRM_VERIFIED_CHANGE',
 rejectionReason?:string
}
export function decide(raw:unknown,text:string,server:Server,diagnose?:(d:Diagnostics)=>void,
 report?:(d:Resolution)=>void):Outcome{
 const x=decodeAction(raw)
 const audit:Resolution={requestedAction:x?.action??'INVALID',conflict:false,verifiedFields:[],issues:[],resolution:'NOT_VALIDATED'}
 const result=evaluate(x,text,server,audit,diagnose)
 if(result.reason==='CONFIRM')audit.resolution='CONFIRM_VERIFIED_CHANGE'
 else if(result.tool)audit.resolution='NO_CHANGE'
 else{
  audit.rejectionReason=result.reason??result.status
  if(!audit.issues.length)audit.issues.push(audit.rejectionReason)
  if(audit.resolution==='NO_CHANGE'||result.status==='REFUSED'||result.status==='DENIED')audit.resolution='POLICY_BLOCKED'
 }
 report?.(audit)
 return result
}
function evaluate(x:Action|undefined,text:string,server:Server,audit:Resolution,diagnose?:(d:Diagnostics)=>void):Outcome{
 if(!x||typeof text!=='string'||!text.trim()||text.length>1500||text!==text.normalize('NFC'))return denied('INVALID_INPUT')
 const {actor,turn,context:c,display,now,today}=server
 const current=(s?:Binding)=>s&&s.owner===actor&&s.scope==='current_search'&&s.contextId===c.contextId&&s.revision===c.revision&&Number.isSafeInteger(s.expires)&&s.expires>now
 if(!actor||!c?.contextId||!Number.isSafeInteger(now)||!date(today)||!Number.isSafeInteger(c.revision)||!current(c)||!current(turn)||turn.cancelled!==false||!turn.id||turn.id!==server.activeTurn||c.bookingId||c.stayId)return denied('STALE_OR_FORBIDDEN')
 const call=(intent:string,fields:Field[]=[],bound:Room[]=[])=>authorize({version:'intent-v4',intent,secondary:'NONE',uncertain:false,fields},text,c,undefined,bound,today,true,bound.length?'CURRENT':'NONE')
 if(privateText(text)||x.action==='REFUSE')return call('REFUSE').policy
 const q=normalize(text),explicit=x.action==='PROPOSE_CHANGE',compare=x.action==='COMPARE'
 const search=x.action==='SEARCH_CURRENT'
 const amountChanged=x.amountVnd!==c.budgetTotalVnd||x.unit!=='TOTAL'
 const recover=search&&((x.guests>0&&x.guests!==c.guests)||(x.amountVnd>0&&amountChanged)||
  (x.preference!=='NONE'&&!c.preferences?.some(p=>p.attribute===x.preference.toLowerCase()&&p.value)))
 audit.conflict=recover
 // Eligibility for validation only. No decision or draft is authorized here.
 const validateChange=explicit||recover
 if(c.destination!=='Đà Lạt')return ask('DOMAIN_OR_CONSTRAINT')
 const vetoReason=veto(q,text)
 if(vetoReason)return {...ask('DOMAIN_OR_CONSTRAINT'),question:vetoReason}
 if(c.pending)return ask('PENDING_CHANGE')
 if(/\b(dat phong|book|giu phong|bao gia|chot phong)\b/.test(withoutBooking(q)))return ask('UNSUPPORTED_OPERATION')
 if(/(?<!\p{L})(?:đêm|ngày|sáng|chiều|tối) (?:nay|mai|kia)(?!\p{L})/iu.test(text))return ask('DATES')
 // An unbound proper place immediately after a lodging noun requires clarification.
 const place=text.match(/(?<!\p{L})(?:[Pp]hòng|[Cc]hỗ nghỉ|[Kk]hách sạn|[Nn]ơi ở)\s+(\p{Lu}\p{L}*(?:\s+\p{Lu}\p{L}*)*)/u)
 if(!compare&&place&&normalize(place[1])!==normalize(c.destination))return ask('DOMAIN_OR_CONSTRAINT')
 if(/\b(?:doi ngay|doi lich|tuan sau|ngay mai|cuoi tuan|thang sau|thang nay|nhan phong|tra phong|them dem|dau thang|cuoi thang|dau tuan|giua tuan|doi thoi gian)\b|\d+[/-]\d+/.test(q))return ask('DATES')
 if(!bounded(c.guests,20))return ask('GUESTS')
 if(!bounded(c.budgetTotalVnd,max))return ask('BUDGET')
 const nights=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
 const dates=date(c.checkIn)&&date(c.checkOut)&&c.checkIn>=today&&bounded(nights,366)
 if(!dates&&!explicit)return ask('DATES')
 const changeCue=/\b(?:doi|thay|sua|bo|giam|tang)\b/.test(q)||/(?<!\p{L})(?:chuyển|chuyen)(?!\p{L})/iu.test(text)
 if(changeCue&&!explicit){
  // A verified field cannot cover a second, unbound edit. Remove only
  // supported targets from the veto check, never from the evidence input.
  let unresolved=q
  if(recover&&x.amountVnd&&amountChanged)
   unresolved=unresolved.replace(/\b(?:doi|thay doi|sua|giam|tang|chuyen) (?:muc )?(?:ngan sach|muc chi|tien phong|len|xuong)\b/g,'')
  if(recover&&x.guests&&x.guests!==c.guests&&x.guestText.trim()&&text.includes(x.guestText))
   unresolved=unresolved.replace(normalize(x.guestText),'#').replace(/\b(?:doi|chuyen|tang|giam) (?:so khach )?(?:(?:thanh|len|xuong|sang) )?#/g,'')
  if(!recover||/\b(?:doi|thay|sua|bo|giam|tang|chuyen)\b/.test(unresolved))return ask(/ngan sach|gia/.test(q)?'BUDGET':'CHANGE')
 }
 if(recover&&(x.refText.trim()||/\b(?:giu nguyen|tham khao|gia cu|gia cua|gia hien tai|phong vua roi)\b/.test(q)))return ask('CHANGE')
 const fields:Field[]=[],draft:Draft={},ignored:string[]=[],problems:string[]=[]
 const counts=[...text.matchAll(countPattern)]
 const guest=x.guests||c.guests
 const count=counts[0]
 if(x.guests===c.guests)ignored.push('guests')
 const group=/(?<!\p{L})(?:bé|trẻ|em bé)(?!\p{L})/iu.test(text)||
   /\b(?:va|them|cung) (?:\d+|\w+) (?:ban|thanh vien|dong nghiep|nguoi)\b/.test(q)
 if(group||count&&negated(text.slice(0,count.index))||!count&&/\b(nhom|doan|cap|gia dinh)\b/.test(q)||counts.length>1||count&&((Number(count[1])||words.indexOf(count[1].toLowerCase()))!==guest||
 /\b(them|bot|giam di|hoac|den|tre|nho|muoi|cap|doi voi)\b/.test(q))||
 !count&&(/\b(?:khach(?! san)|nguoi|dua|thanh vien)\b/.test(q)||guest!==c.guests)||
 guest!==c.guests&&(!validateChange||!x.guestText.trim()||!text.includes(x.guestText)||!x.guestText.includes(count?.[1])))problems.push('GUESTS')
 else if(count){
  const proof=field('GUESTS','SET',count[0],guest)
  if(!evidence([proof],text))problems.push('GUESTS')
  else if(guest!==c.guests){fields.push(proof);draft.guests=guest}
  else if(!compare)fields.push(proof)
 }
 const moneySignal=/(?<!\p{L})(?:triệu|củ|nghìn|ngàn|vnd|đồng|rưỡi|mỗi đêm)(?!\p{L})|\d+k\b|₫/iu.test(text)||
  /\b(?:doi|nang|tang|giam) (?:muc )?(?:gia|ngan sach)\b/.test(q)
 const diag:Diagnostics={amount:!x.amountVnd?'AMOUNT_MISSING':!x.amountText.trim()?'SPAN_EMPTY':
   text.includes(x.amountText)?'LITERAL':'SPAN_NOT_LITERAL',verified:false,value:'UNVERIFIED',unit:timeUnit(x,text),preference:'NONE',issues:[]}
 const at=text.indexOf(x.amountText)
 if(x.amountVnd&&at>=0&&x.amountText&&
    (negated(text.slice(0,at))||/\b(khong|dung|khoi|chua)\b/.test(normalize(x.amountText))))problems.push('BUDGET_CONFLICT')
 else if(!!x.amountVnd!==(x.unit!=='NONE')){
  const scope=x.amountVnd?spendingScope(x,text,diag):undefined
  if(typeof scope==='string')problems.push(scope)
  else if(explicit&&scope&&!x.unitText.trim()&&scope.raw===x.amountText&&
     evidence([field('VND','EXACT',x.amountText,x.amountVnd)],text))draft.amountVnd=x.amountVnd
  problems.push(x.amountVnd?'UNIT':'AMOUNT')
 }
 else if(x.amountVnd){
  if(!amountChanged)ignored.push('budgetTotalVnd')
  if(amountChanged&&!validateChange)problems.push('BUDGET')
  else if(amountChanged||moneySignal){
   const proof=price(x,text,diag,recover&&amountChanged)
   if(typeof proof==='string'){
    // An ungrounded switch of basis alone still needs budget clarification.
    const ungrounded=recover&&!moneySignal&&!x.amountText.trim()&&proof==='AMOUNT'
    problems.push(ungrounded?'BUDGET':proof)
   }
   else if(amountChanged){
    const total=x.amountVnd*(x.unit==='NIGHT'?nights:1)
    if(!dates){Object.assign(draft,{amountVnd:x.amountVnd,unit:x.unit});problems.push('DATES')}
    else if(!bounded(total,max))problems.push('OVERFLOW')
    else if(total===c.budgetTotalVnd){
     if(search){ignored.push('budgetTotalVnd');fields.push(...proof)}
     else problems.push('UNCHANGED_TOTAL')
    }
    else {fields.push(...proof);Object.assign(draft,{amountVnd:x.amountVnd,unit:x.unit,nights,budgetTotalVnd:total})}
   }else if(compare)problems.push('BUDGET')
   else fields.push(...proof)
  }
 }else if(moneySignal)problems.push('BUDGET')
 const pref=preference(x,text)
 if(typeof pref==='string')problems.push(pref)
 else if(pref){
  if((!validateChange&&!search)||c.preferences?.some(p=>p.attribute===x.preference.toLowerCase()&&!p.value))problems.push('PREFERENCE')
  else if(!c.preferences?.some(p=>p.attribute===x.preference.toLowerCase()&&p.value)){
   fields.push(pref.proof);draft.preference=x.preference;draft.preferenceSource=pref.source
  }else ignored.push('preference')
 }
 if(!compare&&(x.rooms.length||/\b(so sanh|phong nay|phong do)\b/.test(q)))problems.push('ROOMS')
 if(!dates)problems.push('DATES')
 if(search&&!moneySignal&&!diag.verified&&/\b(?:ngan sach|gia phong|muc chi)\s+(?:(?:la|tam|khoang) )?\d/.test(q))problems.push('BUDGET')
 if(moneySignal||(x.amountVnd&&amountChanged)||problems.includes('AMOUNT')){
  diag.preference=problems.some(p=>p.startsWith('PREFERENCE'))?'INVALID':pref?'VERIFIED':'NONE'
  diag.issues=[...new Set([...diag.issues,...problems,...(!x.amountVnd?['AMOUNT']:[]),...(diag.unit==='VERIFIED'?[]:['UNIT'])])]
  diagnose?.(diag)
 }
 if(draft.guests)audit.verifiedFields.push('GUESTS')
 if(draft.budgetTotalVnd)audit.verifiedFields.push('BUDGET')
 if(draft.preference)audit.verifiedFields.push('PREFERENCE')
 if(problems.length){
  audit.resolution='VALIDATION_FAILED'
  audit.issues=[...new Set(problems)]
  if(search)return ask(problems[0])
  const incomplete=problems.length===1&&problems[0]==='UNIT'&&!!draft.amountVnd&&
    x.action==='PROPOSE_CHANGE'&&!x.unitText.trim()&&dates&&bounded(draft.amountVnd,max)
  return {...ask(problems[0],draft),unitReview:incomplete}
 }
 if(x.action==='CLARIFY')return ask('CRITERIA')
 let rooms:Visible[]=[]
 if(compare){
  rooms=display?.rooms??[]
  if(!current(display)||!Array.isArray(rooms)||rooms.length<2||rooms.length>3||new Set(rooms.map(r=>r.id)).size!==rooms.length||!rooms.every(r=>r.name&&r.id&&server.allowed.has(r.id)))return ask('DISPLAY')
  const refs=reference(x,text,rooms)
  if(!refs)return ask('REFERENCE')
  fields.push(...refs)
 }
 // Shared domain policy may only refuse; never adopt a tool or a change from it.
 const edit=explicit||(recover&&!!(draft.guests||draft.budgetTotalVnd||draft.preference))
 if(!edit&&!compare&&!count&&!lodging(text)&&plan(text,c).status==='REFUSED')return call('REFUSE').policy
 const r=call(compare?'COMPARE':edit?'REFINE':'SEARCH',fields,rooms)
 const blocked=guardDecision(r.policy,r.slots?{kind:'search',slots:r.slots}:undefined,c,text,true)
 if(blocked)return ask('POLICY_GUARD')
 if(r.policy.status==='REFUSED')return r.policy
 if(edit){
  // REFINE can also return a budget-only change. Never forward it as a write.
  if(r.policy.change&&!r.policy.tool&&draft.budgetTotalVnd&&r.policy.change.budgetTotalVnd===draft.budgetTotalVnd&&
    Object.keys(r.policy.change).length===1&&!draft.guests&&!draft.preference)
   return {status:'NEEDS_INPUT',reason:'CONFIRM',draft,ignored,revision:c.revision}
  if(!r.slots||!Object.keys(draft).length||r.policy.tool||r.slots.guests!==draft.guests||r.slots.amount!==draft.amountVnd||r.slots.unit!==draft.unit||r.slots.preferences?.[0]!==draft.preference?.toLowerCase())return ask('CHANGE')
  return {status:'NEEDS_INPUT',reason:'CONFIRM',draft,ignored,revision:c.revision}
 }
 if(r.policy.tool!=='search_rooms'||r.policy.change||r.slots||compare&&!r.pair)return ask('POLICY')
 const {destination,checkIn,checkOut,guests,budgetTotalVnd,preferences,sort,mandatory,revision}=c
 return {status:'ANSWER',tool:r.policy.tool,criteria:structuredClone({destination,checkIn,checkOut,guests,budgetTotalVnd,preferences,sort,mandatory}),revision,ignored,pair:r.pair}
}
