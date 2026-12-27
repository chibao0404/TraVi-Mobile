import {matches,schemas} from '../../../core/contract.js'
import type {Tx} from '../../../core/transaction.js'
import {inCity} from '../../catalog/criteria.js'
import {normalize} from '../intent/language.js'
import {type Asked,type ChatDeps,closeTurn,emptyAnswer,keepCards,moveNeeds,offerCards,shownBefore,vnd} from './card-answer.js'
import {bedText} from '../../catalog/beds.js'
import {findHotel,type Understood} from './reading.js'
import {type Card,has,labels} from './room-fit.js'

const why=/\b(?:vi sao|tai sao|sao)\b.*\b(?:dat|re|mac|cao|thap|chenh|khac)\b|\bkhac (?:gi )?nhau\b|\bchenh (?:lech )?gia\b/
const refused=/\b(?:khong|dung) (?:can |muon )?so sanh\b/
const these=/\bso sanh\b.*\b(?:(?:cac|may|nhung|hai|2|ba|3) (?:phong|khach san|cho|noi|lua chon|combo|goi y|cai|the)|(?:o tren|vua roi|vua goi y|ben tren|dau tien))\b/
/** "so sánh giúp mình" names nothing, even where a hotel is called Minh. */
const bare=/\bso sanh(?: (?:giup|cho|gium|di|nhe|nha|voi|minh|toi|em|anh|chung|nhau))*[.!? ]*$/
const order=['nhat','hai','ba','tu','nam','sau']
/** The places in the last list the guest points at: "2 phòng đầu tiên", "phòng 1 và phòng 3", "cái đầu với cái cuối". */
export function pointed(q:string,count:number){
  if(/\b(?:hai|2) (?:\S+ ){1,2}cuoi\b/.test(q))return [count-2,count-1].filter(i=>i>=0)
  if(/\b(?:hai|2|cac|may) (?:\S+ ){1,2}dau\b/.test(q))return [0,1]
  const at=[...q.matchAll(/\b(?:phong|khach san|cai|combo|the|lua chon|so|thu)(?: so| thu)? ([1-6]|nhat|hai|ba|tu|nam|sau)\b|\b(dau)\b|\b(cuoi)\b/g)].map(m=>m[2]?0:m[3]?count-1:/\d/.test(m[1])?+m[1]-1:order.indexOf(m[1]))
  const both=/\b(?:phong|khach san|cai|combo|the|so|thu) [1-6] (?:va|voi|,) ([1-6])\b/.exec(q)
  return [...new Set(both?[...at,+both[1]-1]:at)].filter(i=>i>=0&&i<count)
}
const better=/\bnang hang\b|\bphong (?:tot|xin|cao cap|hang sang) hon\b/
export const compareText=(text:string)=>{const q=normalize(text);return why.test(q)||better.test(q)||/\bso sanh\b/.test(q)}
const common=new Set('hotel resort khach san the saigon danang dalat hanoi hue da nang lat ha noi sai gon'.split(' '))
/** Guests rarely type a full hotel name, so its first telling word is enough: "Novotel", "Biển Ngọc". */
export function namesIn(q:string,name:string){
  if(q.includes(normalize(name)))return true
  const words=name.split(/\s+/).filter(w=>!common.has(normalize(w)))
  if(!words.length)return false
  const short=words[0].length<4||/[^\x00-\x7f]/.test(words[0])
  return (' '+q.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+normalize(words.slice(0,short?2:1).join(' '))+' ')
}
type Named={id:string,name:string,locationId:string,location:{label:string}}
/** The hotels a message means. "Golden Sun" is not every hotel that starts with Golden: the most words win, then a hotel already
 * suggested, then this city. Two full names stay two hotels. */
export function hotelsIn(q:string,hotels:Named[],cityId:string|null,seen:Set<string>){
  const plain=' '+normalize(q).replace(/[^a-z0-9]+/g,' ').trim()+' ',groups=new Map<string,{h:Named,score:number,at:number}[]>()
  for(const h of hotels.filter(h=>namesIn(q,h.name))){
    const words=h.name.split(/\s+/).map(w=>normalize(w).replace(/[^a-z0-9]+/g,'')).filter(w=>w&&!common.has(w)),full=plain.includes(' '+normalize(h.name).replace(/[^a-z0-9]+/g,' ').trim()+' ')
    let score=0
    while(score<words.length&&plain.includes(' '+words.slice(0,score+1).join(' ')+' '))score++
    const key=words[0]??h.name,at=plain.indexOf(' '+key+' ')
    groups.set(key,[...groups.get(key)??[],{h,score:full?99:score,at}])
  }
  return [...groups.values()].flatMap(list=>{
    const best=Math.max(...list.map(x=>x.score)),top=list.filter(x=>x.score===best)
    return best===99?top.map(x=>({...x,at:plain.indexOf(' '+normalize(x.h.name).replace(/[^a-z0-9]+/g,' ').trim()+' ')})):
      top.sort((a,b)=>Number(seen.has(b.h.id))-Number(seen.has(a.h.id))||Number(b.h.locationId===cityId)-Number(a.h.locationId===cityId)).slice(0,1)
  }).sort((a,b)=>a.at-b.at).map(x=>x.h)
}
const km=(n:number)=>n.toLocaleString('vi-VN',{maximumFractionDigits:1})+' km'
/** What the catalog says this room has over the other one. Nothing here is a guess about why a hotel set its price. */
export function edges(a:Card,b:Card){
  // Several rooms have no single bed type or size to compare.
  const mixed=!!(a.combo||b.combo),beds=mixed?'':bedText(a.room.beds),other=mixed?'':bedText(b.room.beds),count=(x:Card)=>x.combo?.roomCount??1
  const [near,far]=[a.distanceToCenterKm,b.distanceToCenterKm]
  return [...Object.keys(labels).filter(k=>!(beds&&other&&/_bed$/.test(k))&&has(a,k)&&!has(b,k)).map(k=>'Có '+labels[k]),
    beds&&other&&beds!==other?'Có '+beds+', phòng kia '+other:'',
    mixed&&count(a)<count(b)?'Chỉ cần '+count(a)+' phòng, nơi kia '+count(b)+' phòng':'',
    !mixed&&a.room.capacity>b.room.capacity?'Ở được '+a.room.capacity+' khách, phòng kia '+b.room.capacity:'',
    a.room.policy.cancelConfirmed&&!b.room.policy.cancelConfirmed?'Hủy được cả khi đã xác nhận':'',
    near!==null&&far!==null&&far-near>=.3?'Gần trung tâm hơn: '+km(near)+' so với '+km(far):'',
    a.price.flashSale&&!b.price.flashSale?'Đang có Flash Sale':''].filter(Boolean).slice(0,4)
}
/** Two real rooms side by side: the gap, what each one has more, and what TraVi does not know. */
export async function answerCompare(t:Asked,{db,search,phase}:ChatDeps,read?:Understood){
  const c=t.criteria,q=normalize(t.text)
  // One hotel cannot be compared with itself, so the list is the newest answer with two or more.
  const before=await shownBefore(db,t),pairs=(read?read.intent==='COMPARE':/\bso sanh\b/.test(q))?before.find(a=>a.cards.length>1):undefined,shown=(pairs??before[0])?.cards??[]
  const catalog=await db.hotel.findMany({where:{roomType:{some:{active:true}}},select:{id:true,name:true,locationId:true,location:{select:{label:true}}}})
  const asked=read?[...read.hotelIds,...(await Promise.all(read.unknown_hotels.map(x=>findHotel(db,x)))).flatMap(x=>x?.id??[])]:[]
  const named=read?asked.flatMap(id=>catalog.find(h=>h.id===id)??[]):bare.test(q)?[]:hotelsIn(q,catalog,c.locationId,new Set(before.flatMap(a=>a.cards.map(x=>x.room.hotelId)))),names=named.map(h=>h.name).join(' và ')
  const close=async(out:any,work?:(tx:Tx)=>Promise<void>)=>{
    if(await phase('VALIDATING'))await phase('DONE',async tx=>{await work?.(tx);await closeTurn(tx,t.id,out,'compare-v1')})
    return true
  }
  const ask=(summary:string)=>close({...emptyAnswer(t),status:'NEEDS_INPUT',summary})
  // Without names the guest means the rooms of an earlier answer.
  const spots=read?[...new Set(read.picks.map(n=>n===-1?shown.length-1:n-1))].filter(i=>i>=0&&i<shown.length):[]
  const upgrade=read?read.intent==='UPGRADE':better.test(q),listed=read?!upgrade&&!named.length&&shown.length>1&&read.picks.length!==1:!refused.test(q)&&!named.length&&shown.length>1&&(these.test(q)||bare.test(q)||/\bso sanh\b/.test(q)&&pointed(q,shown.length).length>1)
  const cities=[...new Set(named.map(h=>h.locationId))]
  if(named.length>1&&cities.length>1)return ask(named.map(h=>h.name+' ở '+h.location.label).join(', ')+'. Hai nơi khác điểm đến nên giá không cùng một chuyến đi. Bạn chọn hai khách sạn cùng nơi để mình so nhé.')
  // The hotels belong to an earlier search: go back to its dates and guests instead of asking the guest to choose again.
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(Date.now())
  const from=named.length?before.find(a=>a.cards.some(x=>named.some(h=>h.id===x.room.hotelId))&&a.criteria?.locationId===cities[0]):pairs??before[0]
  const city=named.length?cities[0]:listed?from?.criteria?.locationId:null
  if(city&&city!==c.locationId&&(named.length>1||listed||!!read||why.test(q))){
    const old=from?.criteria,next=old?.checkIn>=today?old:inCity(c,city),label=catalog.find(h=>h.locationId===city)?.location.label??''
    if(matches(schemas.Criteria,next)){
      const out=emptyAnswer(t),day=(d:string)=>d.slice(8)+'/'+d.slice(5,7)
      return close(out,moveNeeds(out,t,next,'Mình quay lại '+label+(next.checkIn&&next.checkOut?', '+day(next.checkIn)+'–'+day(next.checkOut):'')+(next.guests?' cho '+next.guests+' khách':'')+' để so sánh.'))
    }
  }
  if(named.length>1&&(!c.checkIn||!c.checkOut||!c.guests))return ask('Bạn chọn ngày ở và số khách để mình so giá thật của '+names+' nhé.')
  if(!c.locationId||!c.checkIn||!c.checkOut||!c.guests)return false
  const hotels=named.filter(h=>h.locationId===c.locationId)
  // The older path still compares room names. This one needs two hotels, an earlier list, or a question about the difference.
  if(!upgrade&&!listed&&hotels.length<2&&(read?!named.length||named.length+shown.length<2:!why.test(q)&&/\bso sanh\b/.test(q)&&/\b(?:khach san|cho|noi|cai) (?:nay|do|khac)\b/.test(q)))return ask('Bạn muốn so những khách sạn nào? Bạn nhắn hai tên, hoặc "so sánh cái thứ 1 và thứ 2" theo danh sách vừa gợi ý nhé.')
  if(!read&&!upgrade&&!listed&&hotels.length<2&&!why.test(q)||!hotels.length&&!shown.length)return false
  if(!await phase('RETRIEVING'))return true
  const found=await search(),out=emptyAnswer(t)
  const cheapest=(list:Card[])=>[...list].sort((a,b)=>a.price.totalVnd-b.price.totalVnd),of=(hotelId:string)=>cheapest(found.items.filter(x=>x.room.hotelId===hotelId))[0]
  const places=listed?read?spots:pointed(q,shown.length):[],wanted=places.length>1?places.map(i=>shown[i]):shown,all=listed&&places.length<2
  // The room of the earlier answer, read again with today's price. When it is gone, another way to stay in that hotel.
  const first=hotels.flatMap(h=>of(h.id)??[]),seen=wanted.flatMap(x=>found.items.find(y=>y.room.id===x.room.id&&!!y.combo===!!x.combo)??of(x.room.hotelId)??[])
  const list=[...first,...seen.filter(x=>!first.some(n=>n.room.hotelId===x.room.hotelId))].filter((x,i,l)=>l.findIndex(y=>y.room.id===x.room.id&&!!y.combo===!!x.combo)===i)
  const full=named.length>1?hotels.filter(h=>!of(h.id)).map(h=>h.name):[]
  let pair:Card[]
  if(upgrade){
    const base=list[0] as Card|undefined,next=base&&cheapest(found.items.filter(x=>!x.combo&&!base.combo&&x.room.hotelId===base.room.hotelId&&x.price.totalVnd>base.price.totalVnd))[0]
    pair=next?[next,base]:[]
    if(!next)out.summary=base?base.hotelName+' không còn hạng phòng nào cao giá hơn '+(base.combo?'cách ghép phòng này':base.room.name)+' cho kỳ này.':'Phòng vừa xem không còn trống cho kỳ này.'
  }else{
    pair=full.length?[]:cheapest(list.slice(0,2)).reverse()
    if(full.length)out.summary=full.join(' và ')+' không còn phòng đủ chỗ cho '+c.guests+' khách trong kỳ này nên mình chưa so được.'
    else if(pair.length<2)out.summary='Mình cần hai phòng còn trống trong kỳ này để so sánh. Bạn nhắn tên hai khách sạn nhé.'
  }
  if(pair.length===2){
    const [a,b]=pair,nights=a.price.nights.length,gap=a.price.totalVnd-b.price.totalVnd,more=edges(a,b),less=edges(b,a)
    const rooms=(x:Card)=>x.combo?x.combo.rooms.map(r=>r.quantity+' × '+r.room.name).join(' + '):'1 × '+x.room.name
    const name=(x:Card)=>a.room.hotelId===b.room.hotelId?x.combo?rooms(x):x.room.name:x.hotelName
    out.summary=[all&&shown.length>2?'Mình so từng cặp, bắt đầu với hai lựa chọn đầu tiên vừa gợi ý.':'',gap?(upgrade?'Nâng lên '+name(a)+' thêm ':name(a)+' cao hơn '+name(b)+' ')+vnd(gap)+' cả kỳ, khoảng '+vnd(Math.round(gap/nights))+' mỗi đêm.':name(a)+' và '+name(b)+' cùng giá '+vnd(a.price.totalVnd)+' cả kỳ.',
      a.combo||b.combo?'Giá đã tính đủ chỗ cho '+c.guests+' khách: '+name(a)+' gồm '+rooms(a)+'; '+name(b)+' gồm '+rooms(b)+'.':'',
      more.length?name(a)+' hơn ở chỗ: '+more.map(x=>x[0].toLowerCase()+x.slice(1)).join('; ')+'.':gap?'Theo danh mục, '+name(a)+' không có thêm tiện nghi nào so với '+name(b)+'. Giá do khách sạn đặt.':'',
      less.length?name(b)+' hơn ở chỗ: '+less.map(x=>x[0].toLowerCase()+x.slice(1)).join('; ')+'.':'',
      [...new Set(pair.map(x=>x.room.policy.summary.split('\n')[0].replace(/\.$/,'')))].join(' / ').replace(/\.?$/,'.'),
      'TraVi chưa có diện tích, bữa sáng và đánh giá của khách nên mình không so các phần đó.',all&&shown.length>2?'Muốn so cặp khác, bạn nhắn tên hai khách sạn.':''].filter(Boolean).join(' ')
    out.roomCards=pair
    out.fit=[{roomId:a.room.id,reasons:more,misses:[]},{roomId:b.room.id,reasons:less,misses:[]}]
    out.resultSetId=found.resultSetId
    offerCards(out,pair)
  }else out.status='NEEDS_INPUT'
  if(!await phase('VALIDATING'))return true
  await phase('DONE',async tx=>{
    if(pair.length===2)await keepCards(tx,t,out)
    await closeTurn(tx,t.id,out,'compare-v1')
  })
  return true
}
