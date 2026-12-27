import {bedText} from '../../catalog/beds.js'
import {canonical,normalize} from '../intent/language.js'
import {type Asked,type ChatDeps,closeTurn,emptyAnswer,keepCards,offerCards,shownCards,vnd} from './card-answer.js'
import {facilitiesOf,facilityLabel,type Facility,listed} from './facilities.js'
import {aboutHotels,cardFit} from './highlights.js'
import {type Card,has,labels} from './room-fit.js'
import {namesIn} from './compare-chat.js'
import {amenitiesOf,unknownWishes} from './room-reader.js'
import type {Understood} from './reading.js'
import {seaIn,seaMiss,seaOf,seaReason,wantsSea} from './sea-view.js'

// "Khách sạn thứ hai có bể bơi không?", "chỗ đó có spa không?": a question about one hotel already suggested.
// The place in the list and the facts are exact, so the server answers and no model has to guess.
const order=['nhat','hai','ba','tu','nam','sau','bay','tam','chin','muoi'],noun='(?:khach san|cho o|cho|noi|cai|phong|lua chon|phuong an|the)'
const nth=new RegExp('\\b'+noun+' (?:so|thu) (\\d{1,2}|nhat|hai|ba|tu|nam|sau|bay|tam|chin|muoi)\\b'),first=new RegExp('\\b'+noun+' dau(?: tien)?\\b(?! xe)'),final=new RegExp('\\b'+noun+' cuoi(?: cung)?\\b(?! tuan)')
const that=new RegExp('\\b'+noun+' (?:do|nay|ay|kia|vua roi|vua goi y)\\b')
/** The guest settles on one: "đặt cái đầu tiên", "chốt khách sạn này". It opens the way to the quote and books nothing. */
const booksText=(q:string)=>/\b(?:dat|chot|lay|book|chon)\b/.test(q)&&!/\b(?:khong|dung|chua|khoi) (?:\S+ )?(?:dat|chot|lay|book|chon)\b|\bcho dat\b|\bdat (?:tien|qua|the|nhat|hon)\b|\bda dat\b|\bcho lich trinh\b/.test(q)
/** The hotel a message points at: its place in the last list, 'last' for the end of it, 'that' for the one just talked about. */
export function pointsAt(text:string):number|'last'|'that'|null{
  const q=canonical(text),n=nth.exec(q)?.[1]
  // Looking for something else, near that place, or choosing between several is a new search. Booking has its own path.
  const book=booksText(q)
  if((book?/\b(?:tim|goi y|so sanh|huy|lich trinh|khac)\b/:/\b(?:tim|goi y|doi|thay|gan|cac|nhung|cai nao|cho nao|khach san nao|phong nao|so sanh|dat|giu|chot|huy|chon|khac|lich trinh)\b/).test(q))return null
  if(!book&&!/\bkhong\b|\bthi sao\b|\bthe nao\b|\bbao nhieu\b|\bbao xa\b|\bmay sao\b|\bgi\b|\?/.test(q))return null
  if(n)return /\d/.test(n)?+n-1:order.indexOf(n)
  return first.test(q)?0:final.test(q)?'last':that.test(q)?'that':null
}
type Kept=Parameters<typeof shownCards>[0]&{about?:{facilities:Facility[],amenities:string[],sea?:boolean}}
const several=/\b(?:may|cac|nhung) (?:khach san|cho o|cho|noi|cai|phong|lua chon) (?:nay|do|kia|tren|vua roi|vua goi y)\b/
/** "Mấy cái này có bể bơi không?" asks about every hotel in the last list, so each one is answered. */
async function answerSeveral(t:Asked,{db,phase}:ChatDeps,facilities:Facility[],amenities:string[],lacks:string[]=[]){
  const rows=await db.conversationTurn.findMany({where:{ownerId:t.ownerId,contextId:t.contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:12,select:{validatedResponse:true}})
  const shown=rows.map(r=>shownCards(r.validatedResponse as Kept)).find(l=>l.length)
  if(!shown||shown.length<(lacks.length?1:2)||!await phase('RETRIEVING'))return false
  const hotels=await db.hotel.findMany({where:{id:{in:shown.map(x=>x.room.hotelId)}},select:{id:true,facilities:true}}),out=emptyAnswer(t)
  const lines=[...facilities.map(k=>({label:(k==='beach'?'':'có ')+facilityLabel(k),yes:shown.filter(x=>listed(hotels.find(h=>h.id===x.room.hotelId)?.facilities??[],k))})),...amenities.map(k=>({label:'có '+labels[k],yes:shown.filter(x=>has(x,k))}))].map(({label,yes})=>
    !yes.length?'Trong danh sách vừa rồi, TraVi chưa xác nhận nơi nào '+label+'.':yes.length===shown.length?'Cả '+shown.length+' nơi vừa rồi đều '+label+'.':yes.length+'/'+shown.length+' nơi '+label+': '+yes.map(x=>x.hotelName).join('; ')+'. Các nơi còn lại chưa xác nhận.')
  // "Có bữa sáng không?" only asks for a fact. Listing the same hotels again would not answer it.
  if(lacks.length)lines.push('TraVi chưa có dữ liệu về '+lacks.join(', ')+' nên mình không khẳng định được. Bạn có thể hỏi khách sạn sau khi đặt, bằng cách nhắn "gặp nhân viên" trong đơn.')
  out.summary=lines.join(' ')
  if(await phase('VALIDATING'))await phase('DONE',tx=>closeTurn(tx,t.id,out,'about-v1'))
  return true
}
/** False when nothing suggested before fits, so another path answers. */
export async function answerAbout(t:Asked,{db,search,phase}:ChatDeps,read?:Understood){
  // With a real model every value comes from its structure. The words are read here only when there is none.
  const pick=read?.picks[0],asked=read?.hotelIds[0]
  let at=read?pick===undefined?asked?null:'that' as const:pick===0?'that' as const:pick===-1?'last' as const:pick-1:pointsAt(t.text)
  const q=canonical(t.text),book=read?read.intent==='BOOK':booksText(q)
  if(read?.intent==='ABOUT_ALL'){
    const {facilities:f,amenities:a,unsupported}=read.wants
    return f.length+a.length+unsupported.length>0&&answerSeveral(t,{db,search,phase},f,a,unsupported)
  }
  if(!read&&several.test(q)){
    const f=facilitiesOf(t.text),a=amenitiesOf(t.text)
    return !book&&f.length+a.length>0&&!/\b(?:tim|so sanh|re)\b/.test(q)?answerSeveral(t,{db,search,phase},f,a):false
  }
  if(!read&&at===null&&!book)return false
  const rows=await db.conversationTurn.findMany({where:{ownerId:t.ownerId,contextId:t.contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:30,select:{validatedResponse:true}})
  const answers=rows.map(r=>r.validatedResponse as Kept),lists=answers.map(shownCards).filter(l=>l.length)
  // An answer about one hotel is no list, so "cái đầu tiên" still means the list before it.
  const named=(l:Card[])=>l.findIndex(x=>read?x.room.hotelId===asked:namesIn(q,x.hotelName))
  const listedAt=at==='that'?lists[0]:at===null?lists.find(l=>named(l)>=0):lists.find(l=>l.length>1)??lists[0]
  // A hotel asked by name needs no earlier list.
  if(!listedAt&&!read)return false
  const shown=listedAt??[]
  if(at===null){if(!read&&(/\b(?:tim|so sanh|lich trinh|theo doi|doi|gan)\b/.test(q)||shown.filter(x=>namesIn(q,x.hotelName)).length>1))return false;at=named(shown)}
  const out=emptyAnswer(t),finish=async(work?:Parameters<ChatDeps['phase']>[1])=>{
    if(await phase('VALIDATING'))await phase('DONE',async tx=>{await work?.(tx);await closeTurn(tx,t.id,out,'about-v1')})
    return true
  }
  const card:Card|undefined=at==='that'?shown.length===1?shown[0]:undefined:shown[at==='last'?shown.length-1:at]
  if(!card&&(at!==-1||!asked)){
    out.status='NEEDS_INPUT'
    out.summary=!shown.length?'Bạn đang hỏi khách sạn nào? Bạn nhắn tên khách sạn nhé.':at==='that'?'Bạn đang hỏi khách sạn nào: '+shown.map((x,i)=>(i+1)+'. '+x.hotelName).join('; ')+'? Bạn nhắn "khách sạn thứ hai" hoặc tên khách sạn nhé.':'Danh sách vừa rồi có '+shown.length+' khách sạn. Bạn chọn số từ 1 đến '+shown.length+' nhé.'
    return finish()
  }
  if(!await phase('RETRIEVING'))return true
  const hotel=await db.hotel.findUnique({where:{id:card?.room.hotelId??asked},select:{id:true,name:true,stars:true,facilities:true,address:true,checkInTime:true,checkOutTime:true,roomType:{where:{active:true},select:{name:true}}}})
  if(!hotel)return false
  const c=t.criteria,plain=normalize(t.text)
  let facilities=read?read.wants.facilities:facilitiesOf(t.text),amenities:string[]=read?read.wants.amenities:amenitiesOf(t.text)
  // "Còn cái đầu tiên thì sao?" asks the same thing about another hotel.
  let sea=read?read.wants.sea_view:wantsSea(t.text)
  if(!read&&!sea&&!facilities.length&&!amenities.length&&/\bthi sao\b/.test(q)){const kept=answers[0]?.about;facilities=kept?.facilities??[];amenities=kept?.amenities??[];sea=!!kept?.sea}
  const found=c.locationId&&c.checkIn&&c.checkOut&&c.guests?await search():null,mine=found?.items.filter(x=>x.room.hotelId===hotel.id)??[]
  const same=mine.find(x=>!!card&&x.room.id===card.room.id&&!!x.combo===!!card.combo)??[...mine].sort((a,b)=>a.price.totalVnd-b.price.totalVnd)[0] as Card|undefined
  // The room itself may lack what another room of this hotel has.
  const fits=(x:Card)=>amenities.every(k=>has(x,k))&&(!sea||!!seaOf(x)),room=same&&!fits(same)?[...mine].sort((a,b)=>a.price.totalVnd-b.price.totalVnd).find(fits)??same:same,seen=(room??card) as Card|undefined
  const yes:string[]=[],no:string[]=[]
  for(const k of facilities){const name=listed(hotel.facilities,k);name?yes.push(name[0].toLowerCase()+name.slice(1)):no.push(facilityLabel(k))}
  for(const k of amenities)(seen&&has(seen,k)?yes:no).push(labels[k])
  const views=sea?hotel.roomType.map(r=>r.name).filter(seaIn):[],view=sea&&seen?seaOf(seen):null
  const lines:string[]=[],say=(x:string)=>lines.push(x),km=seen?.distanceToCenterKm
  const cap=(x:string)=>x[0].toUpperCase()+x.slice(1)
  if(yes.length)say(hotel.name+' có '+yes.join(', ')+(amenities.length&&seen&&!seen.combo?' ở '+seen.room.name:'')+'.')
  // "Not listed" is not the same as "does not have it".
  if(no.length)say('TraVi chưa có thông tin xác nhận '+hotel.name+' có '+no.join(', ')+'.')
  if(sea)say(!views.length?'Không có phòng nào của '+hotel.name+' ghi hướng biển trong tên.':hotel.name+' có '+views.length+' loại phòng ghi hướng biển trong tên'+(!found?'':room&&view?', còn trống: '+(room.combo?'cả nhóm phòng bên dưới':room.room.name):', nhưng không còn phòng nào như vậy hợp kỳ này')+'.')
  const lack=read?.asks??[],lacks=read?[...read.wants.unsupported,...lack.includes('REVIEW')?['đánh giá của khách']:[],...lack.includes('PHONE')?['số điện thoại']:[],...lack.includes('SIZE')?['diện tích phòng']:[]]:[...unknownWishes(t.text),...[[/\bdanh gia\b|\breview\b|\bnhan xet\b/,'đánh giá của khách'],[/\bdien thoai\b|\bsdt\b|\bhotline\b/,'số điện thoại'],[/\bdien tich\b|\bmet vuong\b|\bm2\b/,'diện tích phòng']].flatMap(([r,x])=>(r as RegExp).test(q)?[x as string]:[])]
  const all=!lines.length
  const wants=(x:Understood['asks'][number])=>lack.includes(x)
  const asks=read?{far:wants('DISTANCE'),stars:wants('STARS'),price:wants('PRICE'),beds:wants('BEDS'),cancel:wants('CANCEL')||read.wants.cancellable,left:wants('AVAILABILITY'),where:wants('ADDRESS'),times:wants('TIMES'),lack:lacks.length>0}:{far:/\bbao xa\b|\btrung tam\b/.test(q),stars:/\bmay sao\b|\bhang sao\b/.test(q),price:/\bgia\b|\bbao nhieu\b/.test(q),beds:/\bgiuong\b/.test(q),cancel:/\bhuy\b|\bhoan tien\b/.test(plain),left:/\bcon (?:phong|trong|cho)\b|\bhet phong\b/.test(q),where:/\bdia chi\b|\bo dau\b|\bduong nao\b/.test(q),times:/\b(?:nhan|tra) phong\b|\bcheck ?-?(?:in|out)\b/.test(q),lack:lacks.length>0},general=all&&!Object.values(asks).some(Boolean)
  if((asks.stars||general)&&hotel.stars)say(hotel.name+' là khách sạn '+hotel.stars+' sao.')
  else if(asks.stars)say('TraVi chưa có thông tin hạng sao của '+hotel.name+'.')
  if(asks.far||general)say(km===null||km===undefined?'Chưa đo được khoảng cách từ '+hotel.name+' tới trung tâm.':hotel.name+' cách trung tâm khoảng '+km.toLocaleString('vi-VN')+' km.')
  if(asks.where)say(hotel.name+' ở '+hotel.address+'.')
  if(asks.times)say('Nhận phòng từ '+hotel.checkInTime.toISOString().slice(11,16)+', trả phòng trước '+hotel.checkOutTime.toISOString().slice(11,16)+'.')
  if(lacks.length)say('TraVi chưa có dữ liệu về '+lacks.join(', ')+' của '+hotel.name+'.')
  if(asks.beds&&!amenities.length){const beds=!seen||seen.combo?'':bedText(seen.room.beds);say(beds&&seen?cap(seen.room.name)+' có '+beds+'.':'Bạn mở chi tiết để xem loại giường từng phòng nhé.')}
  if(asks.cancel&&seen)say(seen.room.policy.summary.split('\n')[0].replace(/\.?$/,'.'))
  if(room)say((asks.price||asks.left||general?'Kỳ này còn phòng, tổng '+vnd(room.price.totalVnd)+' đã gồm thuế, phí. ':'')+'Phòng chưa được giữ.')
  else if(found)say('Khách sạn này không còn phòng hợp ngày và số khách hiện tại.')
  if(book&&room){lines.length=0;say('Bạn chọn '+hotel.name+', '+(room.combo?room.combo.roomCount+' phòng':room.room.name)+', tổng '+vnd(room.price.totalVnd)+' đã gồm thuế, phí. Bấm "Đặt ngay" bên dưới để xem báo giá và xác nhận. Mình chưa đặt hay giữ phòng thay bạn.')}
  out.summary=lines.join(' ')
  out.about={facilities,amenities,sea}
  if(!room||!found)return finish()
  out.roomCards=[room]
  out.resultSetId=found.resultSetId
  out.fit=[cardFit(room.room.id,(await aboutHotels(db,[room.room.hotelId])).get(room.room.hotelId),[...view?[seaReason[view]]:[],...yes.map(x=>/^(?:gần|giáp)/.test(x)?cap(x):'Có '+x)],[...sea&&!view?[seaMiss]:[],...no.map(x=>'Chưa xác nhận có '+x)])]
  offerCards(out,[room])
  return finish(tx=>keepCards(tx,t,out))
}
