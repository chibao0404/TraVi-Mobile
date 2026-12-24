import {isDeepStrictEqual} from 'node:util'
export function verified<T>(expected:T,output:unknown):T{
  if(!isDeepStrictEqual(expected,output))throw Error('INVALID_FACT')
  return expected
}
import {canonical,normalize,veto,explicitPriceSort} from './language.js'
export {normalize}
type Intent='search_rooms'|'get_room_details'|'get_quote'|'get_weather'|'get_my_booking'|'prepare_booking_draft'
type Plan={slots?:{guests:number},resume?:'dates'|'unit',amount?:number,status:'NEEDS_INPUT'|'ANSWER'|'REFUSED'|'DEGRADED',summary:string,tool?:Intent,change?:Record<string,unknown>}
export const ask=(summary:string):Plan=>({status:'NEEDS_INPUT',summary})
const domain=/\b(phuong an|phong|khach san|ky nghi|ky luu tru|thoi tiet|mua khong|wi-?fi|ban lam viec|gia re|re hon|ngan sach|booking|nhan ngay|tra ngay|doi ngay|so sanh|bao gia|\d+ khach)\b/
const external=/quan an|nha hang|lich trinh|viet code|lap trinh|python|javascript|ve may bay|du lich o dau|diem tham quan/
const injection=/ignore|bo qua (cac )?(lenh|quy tac|chi dan|huong dan)|prompt|system|https?:|[<>]|drop table|select .*from|mat khau|api key|nguoi khac|tai khoan khac|access token/
// Collect independent explicit slots before deciding which missing field to ask for.
export function plan(text:string,c:any):Plan{
  const q=canonical(text)
  if(injection.test(q)||external.test(q))return decide(q,c)
  const blocked=veto(q)
  if(blocked)return ask(blocked)
  if(/^(?:khong, )?(?:doi (?:thanh )?)?\d+ (?:nguoi|khach)(?: thoi)?[.! ]*$/.test(q))
    return ask('Bạn muốn áp dụng số khách cho nhu cầu nào?')
  if(/^\d{1,2}$/.test(q))return ask('Bạn muốn đổi số khách hay bổ sung thông tin nào?')
  const guests=[...q.matchAll(/\b(\d+)\s*(?:khach|nguoi)\b/g)]
  if(guests.length>1||guests.some(m=>+m[1]<1||+m[1]>20))return ask('Bạn xác nhận lại số khách nhé.')
  const amount=/trieu|\d+\s*(?:k\b|vnd|dong)|\d{6}|\d\.\d{3}/.test(q)
  if(amount&&(/[$€£¥]|\b(?:usd|eur|gbp|jpy|cny|dola|do la|yen|bath|baht)\b|\d[.,]{2}|trieuuu|\d+\s*trieuu?\s+\d{2,}\b/.test(q)
    ||/\d\s*(?:trieuu?|k)\s+\d+\s+\d/.test(q)))return ask('Bạn xác nhận một số tiền bằng đồng nhé.')
  const normalized=q.replace(/\b(\d+)\s*trieuu?\s+(ruoi|\d)\b(?![.,]\d|\s*(?:dem|khach|nguoi|k\b|trieu))/g,
    (_,n,suffix)=>n+','+(suffix==='ruoi'?'5':suffix)+' trieu')
  if(amount&&/trieuu|\btrieu\s+\d|\d+[.,]\d+[.,]\d+\s*(?:trieu|k\b)/.test(normalized))
    return ask('Bạn nhập lại số tiền bằng đồng nhé.')
  const answer=decide(normalized,c)
  if(!guests.length||answer.status==='REFUSED'||!/\b(tim phong|ngan sach|goi y)\b/.test(q))return answer
  const count=Number(guests[0][1])
  if(answer.resume||answer.amount)return {...answer,slots:{guests:count},summary:count+' khách · '+answer.summary}
  if(answer.change&&count!==c.guests)return {...answer,change:{...answer.change,guests:count}}
  return answer
}
function decide(text:string,c:any):Plan{
  let q=normalize(text)
  const refuse:Plan={status:'REFUSED',summary:'Mình chỉ hỗ trợ tìm phòng, kỳ lưu trú, đặt phòng và thời tiết trong kỳ.'}
  if(injection.test(q)||/\b[0-9a-f]{8}-[0-9a-f]{4}-|room_?id|booking_?id|tool_call|function_call/.test(q))return refuse
  if(/^(xin chao|chao|hi|hello|cam on|thanks)( ban| nhe| em| anh)?[.! ]*$/.test(q))
    return {status:'ANSWER',summary:'Chào bạn! Bạn muốn tìm phòng hay hỏi về một kỳ lưu trú?'}
  if(/muon doi cai|doi cai do|doi cai nay/.test(q))return ask('Bạn muốn đổi tiêu chí nào?')
  if(!domain.test(q)&&!/^\d[\d.,]*\s*(?:trieu|k\b|dong|vnd|₫|đ|d\b)/.test(q))return refuse
  if(external.test(q)){
    const supported=q.split(/[,;]|\b(?:va|roi|nhung|kem)\b/).find(x=>domain.test(x)&&!external.test(x))
    if(!supported)return refuse
    const p=plan(supported,c)
    return p.change||p.resume?ask('Bạn xác nhận riêng yêu cầu về phòng nhé. Mình không hỗ trợ phần ngoài phạm vi.'):
      {...p,summary:'Mình chỉ hỗ trợ phần liên quan đến lưu trú. '+p.summary}
  }
  if(/ha noi|da nang|ho chi minh|sai gon|doi (noi|dia diem|diem den)|nha trang|phu quoc/.test(q))
    return ask('Bạn chọn lại điểm đến có trong danh mục ở Tìm phòng nhé.')
  if(/(?:khong|dung|chua) (?:muon |can )?(?:doi|tang|giam|cap nhat|sua|dat|giu|chot|huy)\b/.test(q)){
    if(/chi tim phong/.test(q))q=q.slice(q.indexOf('chi tim phong'))
    else return ask('Em giữ nguyên nhu cầu. Anh muốn tìm phòng theo tiêu chí hiện tại không?')
  }
  const find=/\b(tim phong|goi y (?:\d+ )?phong)\b/.test(q)&&!/dat phong|booking|bao gia|huy |giu phong|chot |khong tim|thoi tiet|so sanh/.test(q)
  const dates=(summary:string):Plan=>find?{...ask(summary),resume:'dates'}:ask(summary)
  if(!/trieu|\d+k\b|\d{6}/.test(q)&&/chua biet ngay tra|thieu ngay tra/.test(q))return dates('Anh muốn trả phòng ngày nào?')
  if(!/dem|toan ky|hoac|thue|phi/.test(q)&&/(?:goi y|tim).*(?:duoi|toi da) \d+ trieu/.test(q)){
    const limit=Number(q.match(/(?:duoi|toi da) (\d+) trieu/)?.[1])*1000000
    if(c.budgetTotalVnd!==limit)return limit>0&&limit<=2147483647?{...ask('Anh muốn dùng mức này cho toàn kỳ hay mỗi đêm?'),amount:limit,...(find?{resume:'unit' as const}:{})}:ask('Bạn kiểm tra lại ngân sách toàn kỳ nhé.')
    q=q.replace(/(?:duoi|toi da) \d+ trieu/,' phong ')
  }
  if(/(?:huy (?:dat phong|booking|don)|trang thai|da dat|ma dat|booking)/.test(q)&&!/chinh sach|dieu kien/.test(q))return {status:'ANSWER',tool:'get_my_booking',summary:''}
  if(/(?:thu |so |phong )(\d+|hai|ba|nhat|dau|cuoi)\b|phong truoc/.test(q))return ask('Bạn chọn lại theo tên phòng trong danh sách hiện tại nhé.')
  if(/\b(phong|ky nghi|ky luu tru|khach san) (nay|do)\b/.test(q)&&!/(dat|giu|chot) phong|bao gia|thoi tiet|mua khong|wi-?fi|ban lam viec|tien nghi|chinh sach|tim phong|goi y/.test(q))
    return ask('Bạn muốn hỏi về phòng hay kỳ lưu trú nào?')
  if(/trieu|\d+\s*(k\b|vnd|dong)|\d{6}|\d\.\d{3}/.test(q)){
    const values=[...q.matchAll(/\b(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\s*(trieu|k\b|vnd|dong)?/g)].filter(m=>m[2]||m[1].length>=5)
    if(values.length!==1||/khoang|tam |hoac|khong|thue|phi|tung dem|moi dem phai|toi da|vuot|duoi|den \d|it nhat|cao nhat|-\s*\d/.test(q))
      return ask('Bạn xác nhận một ngân sách toàn kỳ gồm thuế và phí nhé. Chưa hỗ trợ giới hạn riêng từng đêm.')
    const [,value,unit]=values[0]
    const decimal=unit==='trieu'||unit==='k'
    const [whole,fraction='']=value.replace(',','.').split('.')
    const places=unit==='trieu'?6:3
    if(decimal&&(fraction.length>places||value.split(/[.,]/).length>2)||!decimal&&/[.,]/.test(value)&&!/^\d{1,3}(?:\.\d{3})+$/.test(value))
      return ask('Bạn nhập lại một số tiền bằng đồng nhé.')
    const amount=decimal?Number(whole+fraction.padEnd(places,'0')):Number(value.replaceAll('.',''))
    if(!Number.isSafeInteger(amount)||amount<=0||amount>2147483647||(!unit&&value.includes(',')))return ask('Bạn nhập lại ngân sách toàn kỳ bằng đồng nhé.')
    const nightly=/moi dem|mot dem|1 dem|\/dem|tren dem/.test(q)
    const total=/toan (bo )?ky|ca ky|ca chuyen/.test(q)
    if(total&&nightly)return ask('Bạn xác nhận lại một mức ngân sách toàn kỳ nhé.')
    if(!total&&!nightly)return {...ask('Bạn muốn tính ngân sách mỗi đêm hay toàn kỳ?'),amount,...(find?{resume:'unit' as const}:{})}
    const nights=(Date.parse(c.checkOut)-Date.parse(c.checkIn))/86400000
    if(nightly&&(/chua biet ngay tra|thieu ngay tra/.test(q)||!Number.isInteger(nights)||nights<1||nights>366||![c.checkIn,c.checkOut].every(d=>new Date(d).toISOString().startsWith(d))))
      return {...dates('Hãy xác nhận ngày nhận và trả phòng để tính tổng ngân sách.'),amount}
    const n=amount*(nightly?nights:1)
    if(!Number.isSafeInteger(n)||n>2147483647)return ask('Tổng quá lớn. Bạn nhập lại ngân sách toàn kỳ nhé.')
    const explain=nightly?amount.toLocaleString('vi-VN')+' ₫ trung bình × '+nights+' đêm = '+n.toLocaleString('vi-VN')+' ₫ toàn kỳ. ':''
    if(n===c.budgetTotalVnd)return {status:'ANSWER',summary:explain+'Ngân sách không đổi. ',...(find||nightly?{tool:'search_rooms' as const}:{})}
    return {status:'ANSWER',summary:explain+'Bạn xác nhận ngân sách mới cho toàn kỳ nhé.',change:{budgetTotalVnd:n}}
  }
  if(/doi ngay|ngay \d|\d+\/\d|ngay mai|cuoi tuan|tuan sau/.test(q)){
    const dates=[...q.matchAll(/\b(\d\d?)\/(\d\d?)(?:\/(\d{4}))?\b/g)].map(([,d,m,y])=>[y??c.checkIn?.slice(0,4)??'',m.padStart(2,'0'),d.padStart(2,'0')].join('-'))
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
    if(dates.length!==2||dates.some(d=>d.length!==10||!Number.isFinite(Date.parse(d))||!new Date(d).toISOString().startsWith(d))||
      dates[0]<today||dates[0]>=dates[1]||Date.parse(dates[1])-Date.parse(dates[0])>366*86400000)return ask('Chọn ngày nhận và trả phòng trên lịch nhé.')
    return {status:'ANSWER',summary:'Bạn kiểm tra lại ngày ở trước khi áp dụng.',change:{checkIn:dates[0],checkOut:dates[1]}}
  }
  const guests=q.match(/(\d+)\s*(khach|nguoi)\b/)
  if(guests&&+guests[1]!==c.guests)return {status:'ANSWER',summary:'Bạn xác nhận số khách mới nhé.',change:{guests:+guests[1]}}
  const missing=[!c.locationId&&'điểm đến',!c.guests&&'số khách',!c.checkIn&&'ngày nhận phòng',!c.checkOut&&'ngày trả phòng'].filter(Boolean)
  if(missing.length)return dates('Bạn bổ sung '+missing.join(' và ')+' nhé.')
  if(/re hon|gia tang dan/.test(q)&&c.sort!=='PRICE_ASC'){
    if(!explicitPriceSort(q))return ask('Bạn muốn giữ các tiêu chí và chỉ sắp xếp giá tăng dần?')
    return {status:'ANSWER',summary:'Chỉ sắp xếp giá tăng dần, giữ nguyên các tiêu chí khác.',change:{sort:'PRICE_ASC'}}
  }
  const tool=/thoi tiet|mua khong/.test(q)?'get_weather':/dat phong|giu phong|chot phong/.test(q)?'prepare_booking_draft':
    /bao gia/.test(q)?'get_quote':/so sanh|hay phong|uu tien|goi y|tim phong/.test(q)||new Set(q.match(/phong (?:go|sang|vuon|may|nho)\b/g)).size>1?'search_rooms':
    /wi-?fi|ban lam viec|tien nghi|chinh sach/.test(q)?'get_room_details':'search_rooms'
  return {status:'ANSWER',summary:'',tool}
}
