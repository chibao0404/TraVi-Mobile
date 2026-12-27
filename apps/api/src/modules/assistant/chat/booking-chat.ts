import {randomUUID} from 'node:crypto'
import {closedFor,type RequestDraft,type RequestKind} from '../../bookings/booking-requests.js'
import {denial,detail,localDay} from '../../bookings/booking.view.js'
import {privateText} from '../intent/intent.js'
import {normalize} from '../intent/language.js'
import {type Asked,type ChatDeps,closeTurn,emptyAnswer} from './card-answer.js'

const kinds:[RequestKind,RegExp,string][]=[
  ['SUPPORT',/\b(?:gap|noi chuyen voi|chuyen (?:cho|sang)|lien he|goi|can) (?:\S+ ){0,2}nhan vien\b|\b(?:nguoi that|tong dai|khieu nai|phan nan|ho tro vien|overbook\w*|loi thanh toan|su co)\b|\b(?:gap|noi chuyen voi|lien he|nhan|goi) (?:\S+ )?khach san\b/,'chuyển cho nhân viên khách sạn'],
  ['EARLY_CHECK_IN',/\b(?:nhan phong|check ?-?in|den) (?:\S+ )?som\b/,'xin nhận phòng sớm'],
  ['LATE_CHECK_OUT',/\b(?:tra phong|check ?-?out) (?:\S+ )?(?:muon|tre)\b/,'xin trả phòng muộn'],
  ['EXTRA_BED',/\bgiuong phu\b|\bthem (?:mot |1 )?(?:giuong|nem|noi)\b|\b(?:noi|cui) (?:em be|tre em|cho be)\b/,'xin giường phụ'],
  ['DATE_CHANGE',/\b(?:doi|chuyen|lui|hoan) (?:lai |sang )?(?:ngay|lich)\b|\bdoi ky o\b/,'xin đổi ngày']]
const cancel=/\bhuy\b|\bhoan (?:tien|lai tien|phi)\b|\bphi huy\b|\bchinh sach\b/
/** "Mình muốn hủy đơn" is about an order. "Có hủy miễn phí không?" is about the rooms being looked at. */
const cancelling=(q:string)=>/\bhuy (?:\S+ ){0,2}(?:don|dat phong|phong (?:da|vua) dat|booking)\b/.test(q)&&!/\bchinh sach\b|\b(?:khong|dung) huy\b/.test(q)
const kindOf=(q:string)=>kinds.find(([,rule])=>rule.test(q))
/** Questions about a booking. Without a booking open only clear requests count, so room searches keep their path. */
export function bookingText(text:string,open:boolean){
  const q=normalize(text),kind=kindOf(q)
  return open?!!kind||cancel.test(q):cancelling(q)||!!kind&&(kind[0]==='SUPPORT'||/\b(?:don|dat phong|da dat|phong da dat)\b/.test(q))
}
/** Answers from the booking's own policy, or prepares a request. The guest reads it and sends it; nothing leaves here by itself. */
export async function answerBooking(t:Asked&{bookingId:string|null},{db,phase}:Pick<ChatDeps,'db'|'phase'>,/** From the model's structure; null asks about cancelling. */given?:RequestKind|'CANCEL'|null){
  const {id,ownerId,contextId,text}=t,q=normalize(text),out=emptyAnswer(t),kind=given===undefined?kindOf(q):kinds.find(([k])=>k===given)
  const finish=(evidence?:{version:number,resourceId:string})=>phase('DONE',async tx=>{
    if(evidence&&!await tx.booking.count({where:{id:evidence.resourceId,ownerId,version:evidence.version}}))throw Error('STALE_BOOKING')
    for(const {version,...e} of out.evidence)await tx.evidence.create({data:{...e,turnId:id,resourceVersion:version}})
    await closeTurn(tx,id,out,'booking-v1')
  })
  if(!await phase('RETRIEVING'))return true
  const now=new Date(),live={status:{in:['PENDING','CONFIRMED']},checkOut:{gte:new Date(localDay(now,'Asia/Ho_Chi_Minh'))}}
  const rows=await db.booking.findMany({where:{ownerId,...(t.bookingId?{id:t.bookingId}:live)},include:{...detail,roomType:{select:{name:true,hotel:{select:{name:true,location:{select:{timezone:true}}}}}}},take:2})
  if(rows.length!==1){
    out.status='NEEDS_INPUT'
    out.summary=rows.length?'Bạn có nhiều đơn đặt phòng. Bạn bấm phần ngữ cảnh ở đầu trang, chọn đơn cần hỗ trợ rồi nhắn lại nhé.':kind?'Bạn chưa có đơn đặt phòng nào đang hoạt động để gửi yêu cầu cho khách sạn.'+(kind[0]==='SUPPORT'?' Bạn nhắn điều cần hỏi, mình hỗ trợ ngay tại đây.':''):'Bạn chưa có đơn đặt phòng nào đang hoạt động.'
    await finish()
    return true
  }
  const [b]=rows,hotel=b.roomType.hotel.name
  if(!kind){
    const refused=denial(b,now),policy=b.policySnapshot as {summary:string}
    out.summary=['Đơn ở '+hotel+(refused?' hiện không hủy được trong app: '+refused[0].toLowerCase()+refused.slice(1):' đang hủy được. Bạn mở chi tiết đặt phòng và xác nhận hủy ở đó.'),
      'Chính sách của đơn: '+policy.summary.replace(/\.?$/,'.'),'TraVi chưa thu tiền nên không có khoản nào phải hoàn.',refused&&b.status==='CONFIRMED'?'Nếu cần, bạn nhắn "gặp nhân viên" để mình chuyển cho khách sạn.':''].filter(Boolean).join(' ')
  }else{
    const closed=closedFor(kind[0],b,localDay(now,b.roomType.hotel.location.timezone))
    if(closed)out.summary=closed
    else{
      const open=await db.bookingRequest.findFirst({where:{bookingId:b.id,kind:kind[0],status:'OPEN'}})
      if(open)out.summary='Bạn đã gửi yêu cầu này cho '+hotel+' và đang chờ trả lời. Mình sẽ báo ở chuông thông báo.'
      else{
        const earlier=await db.conversationTurn.findMany({where:{ownerId,contextId,id:{not:id},state:'COMPLETED',userText:{not:null},expiresAt:{gt:now}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:4,select:{userText:true}})
        const context=earlier.reverse().flatMap(x=>x.userText&&!privateText(x.userText)?[x.userText.trim().slice(0,200)]:[])
        out.request={bookingId:b.id,kind:kind[0],message:text.trim().slice(0,500),context} satisfies RequestDraft
        out.summary='Mình soạn sẵn yêu cầu '+kind[2]+' cho '+hotel+'. Bạn xem lại rồi bấm gửi. '+(kind[0]==='DATE_CHANGE'?'Đơn giữ nguyên ngày và giá cho đến khi bạn đặt đơn mới, vì ngày mới có thể có giá khác.':'Khách sạn trả lời thì yêu cầu mới có hiệu lực.')
      }
    }
  }
  if(t.bookingId){
    const key=randomUUID()
    out.evidenceRefs.push(key)
    out.evidence.push({id:key,kind:'BOOKING',resourceId:b.id,version:b.version,excerpt:b.status,observedAt:now.toISOString()})
    out.actions.push({type:'OPEN_BOOKING',resourceId:b.id,label:'Chi tiết đặt phòng'})
  }
  await finish({resourceId:b.id,version:b.version})
  return true
}
