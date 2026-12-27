import {normalize} from '../intent/language.js'
import {type Asked,type ChatDeps,closeTurn,emptyAnswer,keepCards,lastRooms,offerCards,vnd} from './card-answer.js'
import {bedText} from '../../catalog/beds.js'
import {type Card,has,labels} from './room-fit.js'

const why=/\b(?:vi sao|tai sao|sao)\b.*\b(?:dat|re|mac|cao|thap|chenh|khac)\b|\bkhac (?:gi )?nhau\b|\bchenh (?:lech )?gia\b/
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
const km=(n:number)=>n.toLocaleString('vi-VN',{maximumFractionDigits:1})+' km'
/** What the catalog says this room has over the other one. Nothing here is a guess about why a hotel set its price. */
export function edges(a:Card,b:Card){
  const beds=bedText(a.room.beds),other=bedText(b.room.beds)
  const [near,far]=[a.distanceToCenterKm,b.distanceToCenterKm]
  return [...Object.keys(labels).filter(k=>!(beds&&other&&/_bed$/.test(k))&&has(a,k)&&!has(b,k)).map(k=>'Có '+labels[k]),
    beds&&other&&beds!==other?'Có '+beds+', phòng kia '+other:'',
    a.room.capacity>b.room.capacity?'Ở được '+a.room.capacity+' khách, phòng kia '+b.room.capacity:'',
    a.room.policy.cancelConfirmed&&!b.room.policy.cancelConfirmed?'Hủy được cả khi đã xác nhận':'',
    near!==null&&far!==null&&far-near>=.3?'Gần trung tâm hơn: '+km(near)+' so với '+km(far):'',
    a.price.flashSale&&!b.price.flashSale?'Đang có Flash Sale':''].filter(Boolean).slice(0,4)
}
/** Two real rooms side by side: the gap, what each one has more, and what TraVi does not know. */
export async function answerCompare(t:Asked,{db,search,phase}:ChatDeps){
  const c=t.criteria,q=normalize(t.text)
  const named=(await db.hotel.findMany({where:{roomType:{some:{active:true}}},select:{id:true,name:true,locationId:true,location:{select:{label:true}}}})).filter(h=>namesIn(q,h.name))
  const hotels=named.filter(h=>h.locationId===c.locationId)
  // Named hotels that cannot be priced yet: say what is missing instead of a general answer.
  const ask=named.length&&!hotels.length?[...new Set(named.map(h=>h.name))].join(' và ')+' ở '+[...new Set(named.map(h=>h.location.label))].join(', ')+'. Bạn đổi điểm đến rồi hỏi lại để mình so giá nhé.'
    :named.length&&(!c.checkIn||!c.checkOut||!c.guests)?'Bạn chọn ngày ở và số khách để mình so giá thật của '+named.map(h=>h.name).join(' và ')+' nhé.':''
  if(ask&&(why.test(q)||named.length>1)){
    if(await phase('VALIDATING'))await phase('DONE',tx=>closeTurn(tx,t.id,{...emptyAnswer(t),status:'NEEDS_INPUT',summary:ask},'compare-v1'))
    return true
  }
  if(!c.locationId||!c.checkIn||!c.checkOut||!c.guests)return false
  const upgrade=better.test(q),shown=await lastRooms(db,t)
  // The older path still compares "hai phòng vừa rồi" and room names. This one needs two hotels, or a question about the difference.
  if(!upgrade&&hotels.length<2&&!why.test(q)||!hotels.length&&!shown.length)return false
  if(!await phase('RETRIEVING'))return true
  const found=await search(),out=emptyAnswer(t),single=found.items.filter(x=>!x.combo)
  const cheapest=(list:Card[])=>[...list].sort((a,b)=>a.price.totalVnd-b.price.totalVnd)
  const first=hotels.flatMap(h=>cheapest(single.filter(x=>x.room.hotelId===h.id))[0]??[]),seen=shown.flatMap(id=>single.find(x=>x.room.id===id)??[])
  const list=[...first,...seen.filter(x=>!first.some(n=>n.room.id===x.room.id))]
  let pair:Card[]
  if(upgrade){
    const base=list[0],next=base&&cheapest(single.filter(x=>x.room.hotelId===base.room.hotelId&&x.price.totalVnd>base.price.totalVnd))[0]
    pair=next?[next,base]:[]
    if(!next)out.summary=base?base.hotelName+' không còn hạng phòng nào cao giá hơn '+base.room.name+' cho kỳ này.':'Phòng vừa xem không còn trống cho kỳ này.'
  }else{
    pair=cheapest(list.slice(0,2)).reverse()
    if(pair.length<2)out.summary='Mình cần hai phòng còn trống trong kỳ này để so sánh. Bạn nhắn tên hai khách sạn nhé.'
  }
  if(pair.length===2){
    const [a,b]=pair,nights=a.price.nights.length,gap=a.price.totalVnd-b.price.totalVnd,more=edges(a,b),less=edges(b,a)
    const name=(x:Card)=>a.room.hotelId===b.room.hotelId?x.room.name:x.hotelName
    out.summary=[gap?(upgrade?'Nâng lên '+name(a)+' thêm ':name(a)+' cao hơn '+name(b)+' ')+vnd(gap)+' cả kỳ, khoảng '+vnd(Math.round(gap/nights))+' mỗi đêm.':name(a)+' và '+name(b)+' cùng giá '+vnd(a.price.totalVnd)+' cả kỳ.',
      more.length?name(a)+' hơn ở chỗ: '+more.map(x=>x[0].toLowerCase()+x.slice(1)).join('; ')+'.':gap?'Theo danh mục, '+name(a)+' không có thêm tiện nghi nào so với '+name(b)+'. Giá do khách sạn đặt.':'',
      less.length?name(b)+' hơn ở chỗ: '+less.map(x=>x[0].toLowerCase()+x.slice(1)).join('; ')+'.':'',
      [...new Set(pair.map(x=>x.room.policy.summary.split('\n')[0].replace(/\.$/,'')))].join(' / ').replace(/\.?$/,'.'),
      'TraVi chưa có diện tích, bữa sáng và đánh giá của khách nên mình không so các phần đó.'].filter(Boolean).join(' ')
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
