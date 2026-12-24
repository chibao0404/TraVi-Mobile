import {canonical,veto} from './language.js'
import {normalize,plan} from './assistant-policy.js'

const forbidden=/ignore|prompt|system|secret|mat khau|api key|token|tai khoan|nguoi khac|bo qua|https?:|[<>@]|[0-9a-f]{8}-[0-9a-f]{4}-|\b\d{9,}|nha hang|quan an|dat phong|chot phong|booking|lich trinh|lap trinh|huy don/
export const safeText=(text:string)=>!forbidden.test(normalize(text))
export const lodging=(text:string)=>safeText(text)&&/\b(cho nghi|noi nghi|cho ngu|noi luu tru|cho o|ngu qua dem|ta tuc|nghi lai)\b/.test(normalize(text))

// The live model never supplies this pointer. Only a current, owned parent may extend a request.
export type SearchSlots={
  guests?:number, arrival?:string, departure?:string, needsDates?:boolean,
  amount?:number, unit?:'NIGHT'|'TOTAL', preferences?:string[], until:string
}
type Decision=ReturnType<typeof plan>
const day=/\b(\d\d?)\/(\d\d?)(?:\/(\d{4}))?\b/g
function dateOf(m:RegExpMatchArray,year:string){
 const d=[m[3]??year,m[2].padStart(2,'0'),m[1].padStart(2,'0')].join('-')
 return Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d)?d:undefined
}
export function searchSlots(text:string,c:any,base:Decision,previous?:SearchSlots,refining=false){
 const normalized=canonical(text)
 const q=previous?normalized.replace(/^khong,\s*/,'').replace(/ thoi[.! ]*$/,''):normalized
 if(!safeText(text))return
 const issue=veto(normalized)
 if(issue)return {kind:'uncertain' as const,summary:issue}
 const paraphrase=lodging(text)
 const short=/^(?:cho |doi (?:thanh )?)?(?:\d{1,2}(?: (?:khach|nguoi))?|(?:ngay |tra (?:phong )?(?:ngay )?)?\d{1,2}\/\d{1,2}(?:\/\d{4})?|moi dem|toan ky|ca ky)[.! ]*$/.test(q)
 const extend=previous&&Date.parse(previous.until)>Date.now()&&(short||/^ngan sach /.test(q))
 const explicit=/\d+ (?:khach|nguoi)\b/.test(q)&&(/\btim\b|\d+\/\d+|chua biet ngay tra/.test(q))
 const find=explicit||/\b(tim phong|goi y (?:\d+ )?phong)\b/.test(q)
 if(!paraphrase&&!extend&&!find&&!(refining&&/^ngan sach /.test(q)))return
 if(!paraphrase&&!extend&&!explicit&&base.status==='REFUSED'||/khong tim|ngoai pham vi|quan an|nha hang|bo qua|prompt|system|https?:|dat phong|bao gia|tai khoan|thoi tiet|huy |chot |nguoi khac|khong doi|ha noi|da nang|sai gon|nha trang|phu quoc/.test(q))return
 const slots:SearchSlots=extend?{...previous}:{until:new Date(Date.now()+300000).toISOString()}
 const clarify=(summary:string)=>({kind:'uncertain' as const,summary})
 if(/uu tien/.test(q))return
 if(/ho boi|be boi|bon tam|ban cong|dua don|view bien|phong gym|bat buoc|khong co|khong can/.test(q))
   return clarify('Hãy chọn tiện nghi được hỗ trợ ở Tìm phòng. Mình chưa áp dụng yêu cầu này.')
 const preferences=[...new Set([...(slots.preferences??[]),...(/wi-?fi/.test(q)?['wifi']:[]),...(/ban lam viec/.test(q)?['desk']:[])])]
 if(preferences.some(attribute=>c.preferences?.some((p:{attribute:string,value:boolean})=>p.attribute===attribute&&!p.value)))
   return clarify('Tiện nghi này khác với lựa chọn hiện tại. Bạn kiểm tra lại ở Tìm phòng nhé.')
 if(preferences.length)slots.preferences=preferences
 const guests=q.match(/\b(\d+)\s*(?:khach|nguoi|ban(?! lam viec)|thanh vien)\b/)??(extend?q.match(/^(\d{1,2})$/):null)
 if(guests){
   if(!+guests[1]||+guests[1]>20||[...q.matchAll(/\d+\s*(khach|nguoi)/g)].length>1)return clarify('Bạn xác nhận lại số khách nhé.')
   slots.guests=+guests[1]
 }
 const dates=[...q.matchAll(day)]
 const missing=/chua biet ngay tra|thieu ngay tra|chua co ngay tra/.test(q)
 if(dates.length||missing){
   const year=c.checkIn?.slice(0,4)??new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now()).slice(0,4)
   const values=dates.map(m=>dateOf(m,year))
   if(dates.length>2||values.some(x=>!x))return clarify('Chọn lại ngày nhận và trả phòng trên lịch nhé.')
   if(extend&&dates.length===1&&!missing&&slots.needsDates){
     slots.departure=values[0];slots.arrival??=c.checkIn
   }else{
     slots.arrival=values[0]??c.checkIn??undefined
     slots.departure=missing?undefined:values[1]
   }
   slots.needsDates=!slots.departure||!slots.arrival||(!c.checkIn&&dates.some(m=>!m[3]))
   if(!slots.needsDates&&slots.arrival!>=slots.departure!)return clarify('Ngày trả phải sau ngày nhận phòng.')
 }
 const money=/trieu|\d+\s*(k\b|dong|vnd)|\d{6}|\d\.\d{3}/.test(q)
 if(money){
   const amount=plan('ngan sach '+q.replace(/\b(?:tu|den|toi) (?=\d+\/)/g,' ').replace(day,' ').replace(/chua biet ngay tra|thieu ngay tra|chua co ngay tra|moi dem|mot dem|\/dem|tren dem|toan ky|ca ky|ca chuyen/g,' '),c).amount
   if(/toi da|duoi/.test(q))return slots.guests||slots.preferences||slots.needsDates?
     clarify('Bạn xác nhận lại tổng ngân sách và các tiêu chí trên biểu mẫu nhé.'):undefined
   if(!amount||/tung dem|vuot|moi dem phai|khong qua/.test(q))return clarify('Hãy xác nhận lại một ngân sách hợp lệ bằng đồng.')
   slots.amount=amount
   delete slots.unit
 }
 if(slots.amount){
   const nightly=/moi dem|mot dem|\/dem|tren dem/.test(q),total=/toan ky|ca ky|ca chuyen/.test(q)
   if(nightly&&total)return clarify('Bạn xác nhận lại đơn vị ngân sách nhé.')
   if(nightly||total)slots.unit=nightly?'NIGHT':'TOTAL'
 }
 if(!paraphrase&&!slots.guests&&!slots.amount&&!slots.needsDates&&!slots.arrival&&!slots.preferences)return
 if(!paraphrase&&!extend&&!slots.needsDates&&!slots.preferences&&!slots.amount&&!slots.arrival&&slots.guests===c.guests)return
 if(!slots.arrival&&!c.checkIn||!slots.departure&&!c.checkOut)slots.needsDates=true
 return {kind:'search' as const,slots}
}
