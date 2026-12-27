import {watchPrice} from '../../price-watch/price-watch.service.js'
import {normalize} from '../intent/language.js'
import type {Understood} from './reading.js'
import {type Asked,type ChatDeps,closeTurn,emptyAnswer,lastRooms,vnd} from './card-answer.js'

/** "Theo dõi giá", "báo mình khi giảm giá". Weather watching keeps its own path. */
export const watchText=(text:string)=>{const q=normalize(text);return !/\bthoi tiet\b/.test(q)&&!/\b(?:khong|dung|ngung|thoi) (?:can )?(?:theo doi|bao)\b/.test(q)&&
  (/\btheo doi\b.*\b(?:gia|phong)\b/.test(q)||/\b(?:bao|nhac)\b.*\b(?:khi|neu|luc)\b.*\b(?:giam gia|gia giam|re hon|sap het|het phong)\b/.test(q))}
const short=(d:string)=>d.slice(8)+'/'+d.slice(5,7)
/** Follows the room of the newest answer, or of the hotel in the message. The guest asked for it, and can stop it in Chuyến đi. */
export async function answerWatch(t:Asked,{db,search,phase}:ChatDeps,read?:Understood){
  const c=t.criteria,out=emptyAnswer(t),q=normalize(t.text)
  const finish=()=>phase('DONE',tx=>closeTurn(tx,t.id,out,'watch-v1'))
  const ask=async(summary:string)=>{out.status='NEEDS_INPUT';out.summary=summary;await finish();return true}
  if((await db.appUser.findUnique({where:{id:t.ownerId},select:{kind:true}}))?.kind!=='REGISTERED')return ask('Bạn đăng nhập để TraVi theo dõi giá và báo cho bạn nhé.')
  if(!c.locationId||!c.checkIn||!c.checkOut||!c.guests)return ask('Bạn chọn điểm đến, ngày ở và số khách để mình theo dõi đúng giá nhé.')
  if(!await phase('RETRIEVING'))return true
  const {items}=await search(),single=items.filter(x=>!x.combo),shown=await lastRooms(db,t)
  const named=single.filter(x=>read?read.hotelIds.includes(x.room.hotelId):q.includes(normalize(x.hotelName))).sort((a,b)=>a.price.totalVnd-b.price.totalVnd)[0]
  const pick=read?.picks[0]??0,chosen=pick>0?shown[pick-1]:pick===-1?shown.at(-1):undefined
  const card=named??single.find(x=>x.room.id===chosen)??shown.flatMap(id=>single.find(x=>x.room.id===id)??[])[0]
  if(!card)return ask('Bạn muốn theo dõi phòng nào? Bạn nhắn tên khách sạn còn phòng trong kỳ này nhé.')
  out.summary='Mình đang theo dõi '+card.room.name+' của '+card.hotelName+', '+short(c.checkIn)+'–'+short(c.checkOut)+', giá hiện tại '+vnd(card.price.totalVnd)+' cả kỳ. Khi giá giảm hoặc phòng sắp hết, bạn sẽ thấy ở chuông thông báo. Phòng chưa được giữ.'
  if(!await phase('VALIDATING'))return true
  await phase('DONE',async tx=>{
    await watchPrice(tx,t.ownerId,{roomId:card.room.id,checkIn:c.checkIn,checkOut:c.checkOut})
    await closeTurn(tx,t.id,out,'watch-v1')
  })
  return true
}
