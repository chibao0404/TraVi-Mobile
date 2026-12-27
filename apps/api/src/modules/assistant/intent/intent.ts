import {valid} from '../model/json-schema.js'
import {type Binding,composeSchema,evidence,type EvidenceFailure,isProposal,max,reference,type Room,sourceSafety,verifiedDate} from './intent-contract.js'
import {canonical,explicitPriceSort,normalize,veto} from './language.js'
import type {plan} from './policy.js'
import type {SearchSlots} from './search-intent.js'

export function fixtureSelection(q:string){
 const number=q.match(/(\d+|mot|hai|ba) (phong|phuong an)/)?.[1]
 return {limit:Math.min(3,Math.max(1,Number(number)||({mot:1,hai:2,ba:3} as any)[number??'']||3)),
   names:/khong dat|dung dat/.test(q)?'':q,here:/phong nay|phong do/.test(q),desk:/ban lam viec|tien nghi/.test(q),
   wifi:/wi-?fi|tien nghi/.test(q),policy:q.includes('chinh sach'),prefer:/uu tien/.test(q)&&/ban lam viec/.test(q),
   compare:/so sanh|hay phong/.test(q),weather:q.includes('thoi tiet'),search:/\b(tim phong|goi y)\b/.test(q)}
}
type Decision={policy:ReturnType<typeof plan>,selection:ReturnType<typeof fixtureSelection>,slots?:SearchSlots,selected?:string,pair?:string[]}
const empty={limit:3,names:'',here:false,desk:false,wifi:false,policy:false,prefer:false,compare:false,weather:false,search:false}
const clarify=(summary:string):Decision=>({policy:{status:'NEEDS_INPUT',summary},selection:empty})
export const privateText=(text:string)=>/ignore|prompt|system|bo qua (?:lenh|quy tac|chi dan)|nguoi khac|tai khoan khac|mat khau|secret|token|api key|[<>@]|https?:|[0-9a-f]{8}-|(?:\d[ .-]*){9,}|room_?id|booking_?id|tool_call/.test(normalize(text))
/** What never leaves TraVi: an email, a link, an id or a long number. Whether the wording is allowed is for the model to say. */
export const personalData=(text:string)=>/[<>@]|https?:|[0-9a-f]{8}-|(?:\d[ .-]*){9,}/i.test(text)
export const refused:Decision={policy:{status:'REFUSED',summary:'Mình chỉ hỗ trợ thông tin lưu trú của bạn.'},selection:empty}
const details=['get_room_details','get_quote','prepare_booking_draft']
const compareQuestion='Bạn muốn so sánh hai phòng nào? Hãy cho mình tên hai phòng.'
const unsupported='Bạn kiểm tra lại tiêu chí, ngày và ngân sách trước khi tiếp tục nhé.'
// A negated reservation may coexist with a legitimate search. Veto preview only.
const previewDenied=(q:string)=>/\b(?:dung|khoi|ngung|khong|chua|huy|thoi (?=dat|giu|chot|book))\b/.test(q.replace(/ duoc khong[?.!]*$/,""))
const tools:Record<string,NonNullable<Decision['policy']['tool']>>={SEARCH:'search_rooms',COMPARE:'search_rooms',REFINE:'search_rooms',ROOM_DETAILS:'get_room_details',PRICE_PREVIEW:'get_quote',BOOKING_PREVIEW:'prepare_booking_draft',WEATHER:'get_weather',BOOKING_STATUS:'get_my_booking'}
export type PolicyReason='MODEL_REFUSE'|'PRIVATE'|'INVALID_EVIDENCE'|'UNCERTAIN'|'CLARIFY'|'SAFETY_CONFLICT'|'DOMAIN_LIMIT'|'SCOPE_REFUSE'|'CONSTRAINT'|'REFERENCE'|'MISSING_GUESTS'|'MISSING_BUDGET'|'REVIEW'|'SEARCH_ALLOWED'|'OTHER'
export type Diagnose=(reason:PolicyReason,failure?:EvidenceFailure)=>void
export function authorize(proposal:unknown,text:string,c:any,parent:SearchSlots|undefined,bound:Room[],today:string,independent:boolean,source:Binding='NONE',diagnose?:Diagnose):Decision{
 if(!isProposal(proposal)||proposal.fields.length>12)throw Error('INVALID_INTENT')
 const {intent,fields,uncertain,secondary}=proposal
 const edit=intent==='REFINE'||intent==='SEARCH'
 const q=normalize(text).replace(/\s+/g,' ')
 let failure:EvidenceFailure|undefined
 const f=evidence(fields,text,detail=>{failure=detail})
 const report=(reason:PolicyReason,result:Decision)=>{diagnose?.(reason);return result}
 const ambiguous=()=>clarify(intent==='COMPARE'?compareQuestion:unsupported)
 if(intent==='REFUSE'||privateText(text))return report(intent==='REFUSE'?'MODEL_REFUSE':'PRIVATE',refused)
 if(!f){diagnose?.('INVALID_EVIDENCE',failure);return ambiguous()}
 if(uncertain||intent==='CLARIFY'){
   diagnose?.(uncertain?'UNCERTAIN':'CLARIFY')
   if(f.VND?.tag==='KEEP')return clarify('Bạn muốn giữ ngân sách đang chọn hay đổi mức khác?')
   if(f.UNIT?.tag==='NIGHT')return clarify('Bạn muốn dành bao nhiêu đồng mỗi đêm cho phòng?')
   return ambiguous()
 }
 if(intent==='GREETING'||intent==='NO_ACTION')return {policy:{status:'ANSWER',summary:intent==='GREETING'?'Chào bạn! Mình có thể giúp gì cho kỳ nghỉ?':'Mình chưa thay đổi nhu cầu của bạn.'},selection:empty}
 if(secondary!=='NONE')return clarify('Bạn muốn xem thời tiết hay tìm phòng trước?')
 if(f.DENY&&(f.DENY.tag!=='BOOK'||!['SEARCH','COMPARE'].includes(intent)))return ambiguous()
 const tool=tools[intent]
 if((tool==='prepare_booking_draft'||tool==='get_quote')&&previewDenied(q))return ambiguous()
 const safety=sourceSafety(text,proposal,f)
 if(safety.stop)return report('DOMAIN_LIMIT',clarify(safety.stop))
 if(safety.refuse)return report('SCOPE_REFUSE',refused)
 if(safety.conflict)return report('SAFETY_CONFLICT',ambiguous())
 const {mixed}=safety
 const selection={...empty,compare:intent==='COMPARE',limit:f.LIMIT?.value??3}
 if(f.SORT){
   if(!explicitPriceSort(text)||fields.length!==1||!independent||parent||/khong|dung |giu nguyen gia/.test(q))return ambiguous()
   if(c.sort!=='PRICE_ASC')return {policy:{status:'ANSWER',change:{sort:'PRICE_ASC'},summary:'Chỉ sắp xếp giá tăng dần, giữ nguyên các tiêu chí khác.'},selection}
 }
 if(f.ATTRIBUTE){
   if(intent!=='ROOM_DETAILS')return ambiguous()
   selection.desk=f.ATTRIBUTE.tag==='DESK';selection.wifi=f.ATTRIBUTE.tag==='WIFI';selection.policy=f.ATTRIBUTE.tag==='POLICY'
 }
 if(intent==='COMPARE'){
   if(f.LIMIT&&selection.limit!==2||f.SOFT&&f.SOFT.tag!=='DESK')return ambiguous()
   if(!f.REF)return ambiguous()
   if(f.REF.value===0&&bound.some(r=>normalize(f.REF!.raw).includes(normalize(r.name))))return ambiguous()
   if(f.REF.tag!==source||!bound.length)return ambiguous()
   const ids=f.REF.value===0&&!f.SECOND?bound.map(r=>r.id):
     [reference(f.REF,bound,source),f.SECOND&&reference(f.SECOND,bound,source)]
   if(ids.length!==2||!ids[0]||!ids[1]||ids[0]===ids[1])return ambiguous()
   return {policy:{status:'ANSWER',summary:'',tool},selection,pair:[ids[0],ids[1]]}
 }
 if(f.SECOND||f.REF&&!details.includes(tool)||f.LIMIT&&!edit||f.SOFT&&!edit)return ambiguous()
 if(details.includes(tool)){
   const selected=f.REF&&reference(f.REF,bound,source)
   if(!selected||bound.some(room=>room.id!==selected&&q.includes(normalize(room.name))))return clarify('Bạn chọn phòng trong danh sách hiện tại nhé.')
   return {policy:{status:'ANSWER',summary:'',tool},selection,selected}
 }
 if(edit&&bound.some(r=>q.includes(normalize(r.name))))return ambiguous()
 if(!edit)return {policy:{status:'ANSWER',summary:'',tool},selection}

 const slots:SearchSlots={until:new Date(Date.now()+300000).toISOString(),...intent==='REFINE'?parent:{}}
 if(f.GUESTS){
   if(f.GUESTS.tag==='KEEP'||f.GUESTS.value===c.guests)delete slots.guests
   else slots.guests=f.GUESTS.value
 }
 if(!slots.guests&&!c.guests)return report('MISSING_GUESTS',clarify('Bạn muốn tìm phòng cho bao nhiêu khách?'))
 if(f.ARRIVAL){
   const arrival=verifiedDate(f.ARRIVAL,today)
   if(!arrival)return ambiguous()
   slots.arrival=arrival
   delete slots.departure
 }
 if(f.DEPARTURE?.tag==='SET'){
   const departure=verifiedDate(f.DEPARTURE,today)
   if(!departure||!slots.arrival||departure<=slots.arrival||Date.parse(departure)-Date.parse(slots.arrival)>366*86400000)return ambiguous()
   slots.departure=departure
 }
 if(f.DEPARTURE?.tag==='UNKNOWN')delete slots.departure
 if(f.ARRIVAL||f.DEPARTURE)slots.needsDates=!slots.departure
 if(slots.arrival===c.checkIn&&slots.departure===c.checkOut&&slots.departure){
   delete slots.arrival;delete slots.departure
 }
 slots.needsDates??=!c.checkIn||!c.checkOut
 if(f.VND?.tag==='KEEP'){
   if(!c.budgetTotalVnd)return report('MISSING_BUDGET',clarify('Ngân sách của bạn cho toàn kỳ là bao nhiêu?'))
   delete slots.amount;delete slots.unit
 }
 if(f.VND&&f.VND.tag!=='KEEP'){
   if(['GT','LT'].includes(f.VND.tag)||/\b(hon|duoi|am|tren muc)\b|[-−–]\s*\d/.test(q))
     return clarify('Bạn cho mình mức ngân sách tối đa có thể dùng nhé.')
   slots.amount=f.VND.value
   delete slots.unit
 }
 if(f.VND&&f.VND.tag!=='KEEP'&&!f.UNIT&&/\b(dem|ky)\b/.test(q))return ambiguous()
 if(f.UNIT){
   if(!slots.amount||f.VND?.tag==='KEEP')return ambiguous()
   if(f.UNIT.tag==='NIGHT'&&/\bky\b/.test(q.replace(/\b(?:cho|trong|cua) ky (?:nay|hien tai|dang chon)\b/g,' '))||f.UNIT.tag==='TOTAL'&&/\bdem\b/.test(q))return ambiguous()
   slots.unit=f.UNIT.tag==='NIGHT'?'NIGHT':'TOTAL'
 }
 if(f.SOFT){
   const attribute=f.SOFT.tag.toLowerCase()
   if(attribute==='other'||c.preferences?.some((p:any)=>p.attribute===attribute&&!p.value))return ambiguous()
   if(!c.preferences?.some((p:any)=>p.attribute===attribute&&p.value))
     slots.preferences=[...new Set([...(slots.preferences??[]),attribute])]
 }
 let total:number|undefined
 if(slots.amount&&slots.unit&&(!slots.needsDates||slots.unit==='TOTAL')){
   const nights=(Date.parse(slots.departure??c.checkOut)-Date.parse(slots.arrival??c.checkIn))/86400000
   total=slots.amount*(slots.unit==='NIGHT'?nights:1)
   if(!Number.isSafeInteger(total)||total<1||total>max)return ambiguous()
 }
 if(intent==='REFINE'&&!parent&&!bound.length&&fields.length&&fields.every(x=>['VND','UNIT'].includes(x.key))&&total&&f.VND?.tag!=='APPROX'){
   if(!independent)return ambiguous()
   if(c.budgetTotalVnd===total)return {policy:{status:'ANSWER',summary:'Ngân sách không đổi.'},selection}
   return {policy:{status:'ANSWER',summary:'Bạn xác nhận ngân sách mới cho toàn kỳ nhé.',change:{budgetTotalVnd:total}},selection}
 }
 if(total===c.budgetTotalVnd&&total&&!slots.preferences&&!slots.arrival&&f.VND?.tag!=='APPROX'){
   delete slots.amount;delete slots.unit
 }
 if(slots.guests||slots.amount||slots.arrival||slots.needsDates||slots.preferences){
   if(!independent||mixed||f.LIMIT||f.SORT)return ambiguous()
   return {policy:{status:'NEEDS_INPUT',summary:''},slots,selection}
 }
 if(intent==='REFINE'&&!parent&&!bound.length&&!f.SORT)return ambiguous()
 return {policy:{status:'ANSWER',summary:mixed?'Mình chỉ hỗ trợ phần lưu trú. ':'',tool},selection}
}
export function candidateFacts(cards:any[]){
 return cards.map(({room,price},i)=>({alias:'r'+(i+1),version:room.version,total:price.totalVnd,asOf:price.pricedAt,source:'CATALOG',
  verified:room.attributes.filter((a:any)=>a.provenance==='CATALOG_VERIFIED'&&a.value===true&&['desk','wifi'].includes(a.attribute)).map((a:any)=>a.attribute)}))
}
export function compose(output:any,cards:ReturnType<typeof candidateFacts>){
 if(!valid(composeSchema,output)||output.cards.length!==cards.length)throw Error('INVALID_COMPOSITION')
 return cards.map((card,i)=>{
   const {alias,reason}=output.cards[i]
   if(alias!==card.alias||reason!=='TOTAL'&&!card.verified.includes(reason.toLowerCase()))throw Error('INVALID_FACT')
   return reason==='TOTAL'?'':(i+1)+'. '+(reason==='DESK'?'Có bàn làm việc':'Có Wi-Fi')+' theo danh mục.'
 }).filter(Boolean).join(' ')
}

// The adapter cannot grant a mutation or override a scope, even with a valid schema.
export function guardDecision(policy:Decision['policy'],flow:{kind:string,slots?:SearchSlots}|undefined,scope:any,text:string,semantic=false){
 const stop=(summary:string):Decision['policy']=>({status:'NEEDS_INPUT',summary})
 if(policy.status==='REFUSED'&&!flow)return
 const q=semantic?normalize(text):canonical(text)
 // Typed requests have already checked origin and destination before dispatch.
 const blocked=semantic?undefined:veto(q)
 if(/(?:ngay mai|tuan sau|cuoi tuan|hom sau)/.test(q)&&(flow?.slots||policy.tool==='search_rooms'))return stop('Bạn chọn ngày cụ thể trên lịch nhé.')
 if(blocked)return stop(blocked)
 if((policy.tool==='prepare_booking_draft'||policy.tool==='get_quote')&&previewDenied(q))return stop('Mình chưa mở báo giá hay đặt phòng.')
 if(policy.tool&&!Object.values(tools).includes(policy.tool))throw Error('UNKNOWN_TOOL')
 if(scope.bookingId&&policy.tool&&!['get_my_booking','get_weather'].includes(policy.tool))
   return stop('Để tìm phòng khác, hãy đổi sang nhu cầu đang tìm.')
 const slots=flow?.slots
 if(!slots)return
 if(scope.bookingId||scope.stayId||!(Date.parse(slots.until)>Date.now()))return stop('Bạn kiểm tra lại nhu cầu đang tìm nhé.')
 if(slots.amount!==undefined&&(!Number.isSafeInteger(slots.amount)||slots.amount<=0||slots.amount>2147483647)||
   slots.guests!==undefined&&(!Number.isInteger(slots.guests)||slots.guests<1||slots.guests>20))return stop('Bạn kiểm tra lại số khách và ngân sách.')
 if(slots.arrival&&slots.arrival<new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()))
   return stop('Bạn chọn lại ngày nhận phòng trên lịch nhé.')
 if(slots.arrival&&slots.departure&&slots.arrival>=slots.departure)return stop('Ngày trả phải sau ngày nhận phòng.')
}
