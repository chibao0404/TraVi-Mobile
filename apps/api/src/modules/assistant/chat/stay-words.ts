import {canonical,normalize} from '../intent/language.js'

// What the server reads itself about dates, people and money, so a model that skips a word cannot make the search answer something else.
const DAY=86400000
export const plusDays=(date:string,days:number)=>new Date(Date.parse(date)+days*DAY).toISOString().slice(0,10)
/** First day of the lunar new year, from the official calendar. */
const lunar=['2027-02-06','2028-01-26','2029-02-13','2030-02-03']

/** Days with a name: "hôm nay", "mùng 2 tết", "giao thừa", "noel". Null when the message has none. */
export function namedDay(text:string,today:string):string|null{
  const q=canonical(text),year=lunar.find(d=>plusDays(d,5)>=today)
  if(/\b(?:hom nay|toi nay|dem nay|trong ngay)\b/.test(q)&&!/\bve trong ngay\b/.test(q))return today
  if(/\bngay mai\b|\btoi mai\b/.test(q))return plusDays(today,1)
  if(/\b(?:noel|giang sinh)\b/.test(q)){const y=today.slice(0,4);return (y+'-12-25'<today?String(+y+1):y)+'-12-24'}
  if(/\btet (?:duong|tay)\b/.test(q)){const y=today.slice(0,4);return today<=y+'-01-01'?y+'-01-01':String(+y+1)+'-01-01'}
  const n=/\b(?:mung|mong) (\d|mot|hai|ba|bon|nam)\b/.exec(q)?.[1]
  if(year&&n&&/\btet\b/.test(q))return plusDays(year,(/\d/.test(n)?+n:['mot','hai','ba','bon','nam'].indexOf(n)+1)-1)
  if(year&&/\bgiao thua\b|\b30 tet\b/.test(q))return plusDays(year,-1)
  return null
}
/** The message talks about a date. When nothing could be read from it, the guest is asked instead of searching the old dates. */
export const talksDate=(text:string)=>{const q=canonical(text)
  return /\b(?:ngay|mung|mong) \d|\b\d\d?\/\d\d?\b|\bthang (?:\d|sau|toi|nay)|\btuan (?:sau|nay|toi|nua)\b|\bcuoi tuan\b|\b(?:ngay mai|hom nay|toi nay|dem nay|giao thua|noel|giang sinh)\b|\b(?:doi|chuyen|lui|hoan) (?:lai |sang )?ngay\b/.test(q)||/(?<!\p{L})(?:tết|ngày kia|ngày mốt)(?!\p{L})/u.test(text.normalize('NFC').toLowerCase())}

const count=(x:string|undefined)=>x===undefined?1:/\d/.test(x)?+x:['mot','hai','ba','bon','nam','sau'].indexOf(x)+1
/** A family told one by one: "2 vợ chồng, 2 bé với ông bà" is six. Null when there is an exact number of guests or nobody is named. */
export function familyOf(text:string):number|null{
  let q=normalize(text),sum=0
  if(/\b\d+ (?:khach|nguoi)\b(?! lon)/.test(canonical(text)))return null
  if(/\b(?:di|o) (?:mot|1) minh\b|\b(?:mot|1) minh (?:toi|minh|thoi)\b/.test(q))return 1
  const take=(rule:RegExp,n:(m:string)=>number)=>{q=q.replace(rule,(_,m)=>{sum+=n(m);return ' '})}
  // "Thang máy cho ông bà" later in the message is about the same two people.
  const pairs=new Set<string>()
  take(/\b(?:hai |2 )?(vo chong|ong ba|bo me|ba me|cha me|cap doi)\b/g,m=>pairs.has(m)?0:(pairs.add(m),2))
  const couple=sum
  take(/\b(\d|mot|hai|ba|bon|nam|sau) (?:nguoi lon|tre em|tre nho|tre|dua tre|be|chau|dua con|con nho|em be|dua)\b/g,count)
  take(/\b(?:nguoi yeu|ban gai|ban trai)\b/g,()=>1)
  if(sum)take(/(?:\b(?:va|voi|cung|them|kem) )(?:em )?(be|chau|con nho|con)\b/g,()=>1)
  if(!sum)return null
  // "Mình với ba mẹ" counts the speaker. "2 vợ chồng mình" already does.
  if(/^(?:.*\b)?(?:minh|toi|em) (?:di )?(?:voi|va|cung|dan)\b/.test(normalize(text))&&!/\bvo chong\b/.test(normalize(text)))sum+=1
  return couple||sum>1?Math.min(sum,21):null
}
/** "Thêm 2 người nữa", "bớt 1 người" counts from the current number. */
export function guestsBy(text:string):number|null{
  const m=/\b(them|bot|giam) (\d{1,2}) (?:khach|nguoi)\b/.exec(canonical(text))
  return m?(m[1]==='them'?1:-1)*+m[2]:null
}
/** "Mỗi phòng 2 người" shares the group out. It is not the size of the group. */
export function perRoom(text:string):number|null{
  const m=/\b(?:moi|1|mot) phong (?:o )?(\d) (?:khach|nguoi)\b|\b(\d) (?:khach|nguoi) (?:o )?(?:moi|1|mot|\/) ?phong\b/.exec(canonical(text)),n=+(m?.[1]??m?.[2]??0)
  return n>0?n:null
}
const amount='(\\d+(?:[.,]\\d+)?) ?(trieu|tr|k)(\\d)?'
const value=(n:string,unit:string|undefined,rest?:string)=>Math.round((+n.replace(',','.')+(rest?+rest/10:0))*(unit==='k'?1000:1000000))
/** "Từ 500k đến 1 triệu", "trên 1 triệu". The lowest and, for a range, the highest price. */
export function priceRange(text:string):{floor:number,cap:number|null}|null{
  const q=canonical(text).replace(/\b(\d+)tr\b/g,'$1 tr').replace(/(\d)tr(\d)/g,'$1 tr$2')
  const two=new RegExp('\\b(\\d+(?:[.,]\\d+)?) ?(trieu|tr|k)?(\\d)? ?(?:-|–|—|den|toi) ?'+amount+'\\b').exec(q)
  if(two){
    const cap=value(two[4],two[5],two[6]),floor=value(two[1],two[2]??two[5],two[3])
    return floor>0&&floor<cap?{floor,cap}:null
  }
  const one=new RegExp('\\b(?:tren|hon|it nhat|toi thieu) '+amount+'\\b').exec(q)??new RegExp('\\btu '+amount+' (?:tro len|do len)\\b').exec(q)
  return one?{floor:value(one[1],one[2],one[3]),cap:null}:null
}
/** "Tiền không thành vấn đề" drops the price limit asked for before. */
export const freePrice=(text:string)=>/\b(?:tien|gia|ngan sach) (?:bac |ca )?(?:khong (?:thanh )?(?:van de|quan trong)|bao nhieu cung duoc|nao cung duoc)\b|\b(?:khong|bo) (?:can )?(?:gioi han|dieu kien|quan tam) (?:ve )?(?:gia|ngan sach|tien)\b/.test(normalize(text))
/** The best class first, then the higher price. */
export const wantsBest=(text:string)=>/\b(?:xin|sang|sang trong|cao cap|dat|dang cap|luxury) nhat\b|\b(?:phong|khach san|cho) (?:that |cuc )?(?:xin|sang trong|cao cap|hang sang)\b/.test(normalize(text))
/** Starts over: earlier wishes no longer count. */
export const startsOver=(text:string)=>/\bbo (?:het|tat ca|moi) (?:cac )?(?:dieu kien|yeu cau|tieu chi|bo loc)\b|\btu dau\b|\btim lai moi\b/.test(normalize(text))
/** "À thôi đổi sang Huế" changes the plan. "Thôi không đổi" stops it. */
export const afterAll=(q:string)=>q.replace(/^(?:(?:a|u|um|oi|nham) )*thoi[, ]+(?=(?:doi|chuyen|lay|cho) )/,'')
