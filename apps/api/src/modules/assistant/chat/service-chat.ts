import type {PrismaClient} from '@prisma/client'
import {readOnly} from '../../../core/transaction.js'
import {flashFeed} from '../../flash-sales/flash-sales.service.js'
import {canonical,normalize} from '../intent/language.js'
import {type Asked,type ChatDeps,closeTurn,emptyAnswer,keepCards,offerCards,shownCards,vnd} from './card-answer.js'
import {aboutHotels,cardFit} from './highlights.js'
import type {Card} from './room-fit.js'

// Questions about TraVi itself: what it can do, how paying works, sales, orders. The server answers from its own data.
// No model is asked, so nothing is made up and nothing is spent.
type Topic='STOP'|'SORRY'|'TICKET'|'BOTH'|'PHONE_GIVEN'|'THANKS'|'ACK'|'HELP'|'WHERE'|'HOURLY'|'CODE'|'SALE'|'PAY'|'REFUND'|'HOLD'|'ORDERS'|'CONTACT'|'TIMES'|'REVIEW'|'SIZE'|'CHOOSE'
const rules:[Topic,RegExp][]=[
  ['THANKS',/^(?:(?:ok|oke|okay|da|vang|roi|tot|hay|tuyet) )*(?:cam on|thank|thanks|thank you|tks)\b.{0,30}$/],
  ['STOP',/^(?:(?:a|u|um) )*(?:thoi|thoi khoi|khoi|thoi bo(?: di)?|bo di|huy di|dung lai|(?:thoi )?khong can(?: nua| dau)?|(?:thoi )?khong (?:tim|dat|di) nua)(?: (?:ban|nhe|nha|di|a))*$/],
  ['SORRY',/\b(?:tra loi|hieu|tim|goi y) (?:\S+ )?sai\b|\bsai (?:roi|bet)\b|\b(?:chan|te|do|toi|kem) qua\b|\b(?:buc minh|vo dung|khong hieu y)\b/],
  ['TICKET',/\bve (?:may bay|tau|xe|tham quan)\b|\bchuyen bay\b/],
  ['BOTH',/\b(?:tim|goi y) (?:phong|khach san|ks|cho o)\b.*\bthoi tiet\b|\bthoi tiet\b.*\b(?:tim|goi y) (?:phong|khach san|ks|cho o)\b/],
  ['HELP',/\b(?:ban|em|tro ly|travi|app) (?:co the )?(?:lam|giup|ho tro|biet lam) (?:duoc )?(?:minh )?(?:gi|nhung gi)\b|\bban la ai\b|\bhuong dan (?:su dung|dung)\b/],
  ['WHERE',/\bchua biet (?:nen )?(?:di|chon|o) (?:dau|noi nao|cho nao|thanh pho nao)\b|\b(?:goi y|de xuat) (?:diem den|thanh pho|noi du lich)\b|\bco (?:khach san )?(?:o )?nhung (?:diem den|thanh pho|tinh) nao\b/],
  ['TIMES',/\b(?:may gio|gio nao|khi nao|gio) (?:thi |duoc )*(?:nhan|tra|check ?-?in|check ?-?out)\b|\b(?:nhan|tra) phong (?:luc |tu )?(?:may gio|gio nao)\b|\bcheck ?-?(?:in|out) (?:luc )?may gio\b/],
  ['HOURLY',/\b(?:theo|vai|may|\d) (?:gio|tieng)\b(?=.*\b(?:phong|nghi|o)\b)|\b(?:phong|nghi|o|thue) (?:\S+ )?(?:theo|vai|may) (?:gio|tieng)\b/],
  ['CODE',/\bma (?:giam|uu dai|khuyen mai)|\b(?:voucher|coupon)\b/],
  ['SALE',/\b(?:khuyen mai|flash ?sale|dang (?:giam gia|sale)|uu dai)\b|\bgiam gia\b(?!.*\b(?:khi|neu|luc)\b)/],
  ['REFUND',/\b(?:hoan|tra lai) tien (?:mat |trong )?(?:bao lau|may ngay|khi nao|the nao|nhu the nao)\b/],
  ['PAY',/\b(?:thanh toan|tra tien|chuyen khoan|momo|dat coc|tra truoc|quet the|the tin dung|the visa)\b/],
  ['HOLD',/^(?!.*\b(?:khong|dung|chua|khoi) (?:can )?giu\b).*\bgiu (?:phong|cho)\b/],
  ['ORDERS',/\b(?:da|tung) dat (?:nhung |cac )?(?:phong|don|khach san|cho) (?:nao|gi|o dau)\b|\b(?:xem|kiem tra) (?:lai )?(?:cac )?(?:don|phong da dat|lich su)\b|\b(?:don|phong) (?:dat (?:phong )?)?cua (?:minh|toi|em)\b/],
  ['CONTACT',/\b(?:so dien thoai|sdt|hotline|email) (?:cua |ben )?(?:khach san|ks|le tan)\b|\bkhach san\b.*\b(?:so dien thoai|sdt|hotline)\b/],
  ['REVIEW',/\b(?:danh gia|review|nhan xet)\b/],
  ['SIZE',/\b(?:met vuong|m2|dien tich)\b|\bphong rong (?:bao nhieu|khong|may)\b/],
  ['CHOOSE',/\bnen (?:chon|o|lay|dat) (?:cai|cho|khach san|phong|ben) nao\b|\b(?:cai|cho|khach san|phong) nao (?:tot|dang tien|hop ly|ok|on|dep) (?:nhat|hon)\b|\b(?:chon|tu van) giup (?:minh|toi|em)\b/]]
/** Which question this is, or null when it belongs to a search. */
export function serviceOf(text:string):Topic|null{
  const q=canonical(text).replace(/[!.,;]+/g,' ').replace(/\s+/g,' ').trim()
  if(/(?<!\d)(?:\+?84|0)(?:[ .-]?\d){9}(?!\d)/.test(text))return 'PHONE_GIVEN'
  if(/^(?:ok|oke|okay|duoc|duoc roi|dong y|vang|da|uh|uhm|u|um)(?: (?:ban|em|nhe|nha|roi|luon|do))*$/.test(q)||/^[\p{Extended_Pictographic}\u200d\ufe0f\s]+$/u.test(text))return 'ACK'
  return rules.find(([,rule])=>rule.test(q))?.[0]??null
}
const short=(d:Date|string)=>{const x=typeof d==='string'?d:d.toISOString();return x.slice(8,10)+'/'+x.slice(5,7)}
const states:Record<string,string>={PENDING:'chờ xác nhận',CONFIRMED:'đã xác nhận',CANCELLED:'đã hủy'}
/** Hotels per city, most first, so the names suggested are places where the guest has a real choice. */
async function bigCities(db:PrismaClient){
  const rows=await db.hotel.groupBy({by:['locationId'],where:{roomType:{some:{active:true}}},_count:{id:true},orderBy:[{_count:{id:'desc'}},{locationId:'asc'}]})
  const names=await db.location.findMany({where:{id:{in:rows.slice(0,6).map(r=>r.locationId)}},select:{id:true,label:true}})
  return {all:rows.length,top:rows.slice(0,6).flatMap(r=>names.find(n=>n.id===r.locationId)?.label??[])}
}
/** False when this message is no question about the service. */
export async function answerService(t:Asked,{db,search,phase}:ChatDeps,/** From the model's structure. The rules above stand in when there is none. */given?:Topic|null){
  const topic=given??serviceOf(t.text)
  if(!topic)return false
  const c=t.criteria,out=emptyAnswer(t),lines:string[]=[],ready=!!(c.locationId&&c.checkIn&&c.checkOut&&c.guests)
  const rows=await db.conversationTurn.findMany({where:{ownerId:t.ownerId,contextId:t.contextId,state:'COMPLETED',expiresAt:{gt:new Date()}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:12,select:{validatedResponse:true}})
  const shown=rows.map(r=>shownCards(r.validatedResponse as Parameters<typeof shownCards>[0])).find(l=>l.length)??[]
  // Without a list there is nothing to choose from, so the message is a search.
  if(topic==='CHOOSE'&&shown.length<2)return false
  // "Đánh giá khách sạn đầu tiên" and a wish such as "được đánh giá cao" are only answered here when nothing else is asked.
  if(!await phase('RETRIEVING'))return true
  let cards:Card[]=[],reasons=new Map<string,string[]>()
  if(topic==='THANKS')lines.push('Không có gì. Khi cần tìm phòng hoặc lên lịch trình, bạn cứ nhắn mình nhé.')
  else if(topic==='STOP')lines.push('Mình dừng ở đây. Khi cần tìm phòng, bạn cứ nhắn mình nhé.')
  else if(topic==='SORRY')lines.push('Xin lỗi bạn. Bạn cho mình biết phần nào chưa đúng: nơi đến, ngày ở, số khách, giá hay tiện nghi? Mình tìm lại ngay.')
  else if(topic==='TICKET')lines.push('TraVi chưa có vé máy bay, vé tàu xe hay vé tham quan. Mình giúp được phần khách sạn, lịch trình và thời tiết kỳ ở.')
  else if(topic==='BOTH')lines.push('Mình làm từng việc một nhé. Bạn nhắn yêu cầu tìm phòng trước, rồi nhắn "thời tiết kỳ ở" để xem dự báo.')
  else if(topic==='ACK')lines.push(shown.length?'Bạn bấm "Đặt ngay" ở khách sạn muốn chọn để xem báo giá, hoặc nhắn thêm yêu cầu để mình lọc tiếp nhé.':'Bạn cho mình biết nơi muốn đến, ngày ở và số khách nhé.')
  else if(topic==='PHONE_GIVEN')lines.push('Bạn không cần gửi số điện thoại trong khung chat. Bạn nhắn nơi muốn đến, ngày ở và số khách, mình tìm phòng ngay.')
  else if(topic==='HELP')lines.push('Mình tìm và so sánh phòng theo nơi, ngày, số khách, giá, tiện nghi; lên lịch trình; xem thời tiết kỳ ở; theo dõi giá và trả lời về đơn đã đặt. Ví dụ: "khách sạn có hồ bơi ở Nha Trang 10-12/1 cho 2 người". Đặt phòng luôn cần bạn xem báo giá và xác nhận.')
  else if(topic==='WHERE'){const x=await bigCities(db);lines.push('TraVi có khách sạn ở '+x.all+' điểm đến. Nhiều lựa chọn nhất là '+x.top.join(', ')+'. Bạn thích nơi nào, đi ngày nào và mấy người?')}
  else if(topic==='HOURLY')lines.push('TraVi chỉ có phòng theo đêm, chưa có phòng theo giờ. Bạn nhắn ngày nhận và trả phòng để mình tìm nhé.')
  else if(topic==='REFUND')lines.push('TraVi chưa thu tiền khi đặt phòng nên không có khoản nào phải hoàn.')
  else if(topic==='PAY')lines.push('TraVi chưa thu tiền trong ứng dụng. Bạn bấm "Đặt ngay" để xem báo giá gồm thuế, phí và chính sách hủy, rồi xác nhận đặt phòng.')
  else if(topic==='HOLD')lines.push('Mình chưa giữ phòng trước được. Phòng chỉ được giữ khi bạn bấm "Đặt ngay", xem báo giá và xác nhận.')
  else if(topic==='CONTACT')lines.push('TraVi chưa có số điện thoại của khách sạn. Khi đã đặt phòng, bạn mở đơn và nhắn "gặp nhân viên" để gửi yêu cầu cho khách sạn.')
  else if(topic==='REVIEW')lines.push('TraVi chưa có đánh giá của khách nên mình không nhận xét thay được. Mình có hạng sao, vị trí, tiện ích và giá để bạn so sánh.')
  else if(topic==='SIZE')lines.push('TraVi chưa có dữ liệu diện tích phòng. Bạn xem sức chứa và loại giường trong chi tiết phòng nhé.')
  else if(topic==='TIMES'){
    const ids=[...new Set(shown.map(x=>x.room.hotelId))],hotels=await db.hotel.findMany({where:ids.length?{id:{in:ids}}:{locationId:c.locationId??undefined},select:{checkInTime:true,checkOutTime:true}})
    const at=(d:Date)=>d.toISOString().slice(11,16),all=[...new Set(hotels.map(h=>at(h.checkInTime)+'|'+at(h.checkOutTime)))]
    lines.push(all.length===1?(ids.length?'Các khách sạn vừa gợi ý':'Các khách sạn ở đây')+' cho nhận phòng từ '+all[0].split('|')[0]+' và trả phòng trước '+all[0].split('|')[1]+'.':'Giờ nhận và trả phòng khác nhau theo khách sạn. Bạn xem trong trang khách sạn nhé.','Muốn nhận sớm hoặc trả muộn, bạn gửi yêu cầu sau khi đặt.')
  }else if(topic==='ORDERS'){
    const items=await db.booking.findMany({where:{ownerId:t.ownerId},orderBy:{createdAt:'desc'},take:5,select:{checkIn:true,checkOut:true,status:true,roomType:{select:{hotel:{select:{name:true}}}}}})
    lines.push(items.length?(items.length<5?'Bạn có '+items.length+' đơn':'5 đơn gần nhất của bạn')+': '+items.map(b=>b.roomType.hotel.name+' '+short(b.checkIn)+'–'+short(b.checkOut)+(states[b.status]?' ('+states[b.status]+')':'')).join('; ')+'. Bạn mở mục Chuyến đi để xem chi tiết.':'Bạn chưa có đơn đặt phòng nào.')
  }else if(topic==='CODE'||topic==='SALE'){
    if(topic==='CODE')lines.push('TraVi chưa có mã giảm giá.')
    const found=ready?await search():null,sale=(found?.items??[]).filter(x=>!x.combo&&x.price.flashSale).sort((a,b)=>b.price.flashSale!.percentOff-a.price.flashSale!.percentOff)
    cards=sale.filter((x,i)=>sale.findIndex(y=>y.room.hotelId===x.room.hotelId)===i).slice(0,3)
    if(cards.length){
      lines.push('Có '+new Set(sale.map(x=>x.room.hotelId)).size+' khách sạn đang giảm giá cho đúng nơi, ngày và số khách của bạn. Phòng chưa được giữ.')
      out.resultSetId=found!.resultSetId
      reasons=new Map(cards.map(x=>[x.room.id,['Đang giảm '+x.price.flashSale!.percentOff+'%']]))
    }else{
      const now=new Date().toISOString(),running=(await readOnly(db,tx=>flashFeed(tx,t.ownerId))).slots.filter(s=>s.startsAt<=now).flatMap(s=>s.items).filter(x=>x.remaining>0)
      if(ready)lines.push('Chưa có phòng nào đang giảm giá cho nơi, ngày và số khách hiện tại.')
      lines.push(running.length?'Flash Sale đang có: '+running.slice(0,3).map(x=>x.hotelName+' giảm '+x.percentOff+'%, ở '+short(x.stayFrom)+'–'+short(x.stayTo)).join('; ')+'. Bạn xem hết ở mục Flash Sale trên Trang chủ.':'Hiện chưa có Flash Sale nào đang chạy.')
    }
  }else if(topic==='CHOOSE'){
    const about=await db.hotel.findMany({where:{id:{in:shown.map(x=>x.room.hotelId)}},select:{id:true,stars:true}}),stars=(x:Card)=>about.find(h=>h.id===x.room.hotelId)?.stars??0
    const cheap=[...shown].sort((a,b)=>a.price.totalVnd-b.price.totalVnd)[0],close=shown.filter(x=>x.distanceToCenterKm!=null).sort((a,b)=>a.distanceToCenterKm!-b.distanceToCenterKm!)[0]
    const top=Math.max(...shown.map(stars)),best=shown.filter(x=>stars(x)===top).sort((a,b)=>a.price.totalVnd-b.price.totalVnd)[0]
    lines.push('Trong '+shown.length+' lựa chọn vừa rồi:',(close===cheap?cheap.hotelName+' vừa rẻ nhất ('+vnd(cheap.price.totalVnd)+' cả kỳ) vừa gần trung tâm nhất ('+close.distanceToCenterKm!.toLocaleString('vi-VN')+' km)':'rẻ nhất là '+cheap.hotelName+' ('+vnd(cheap.price.totalVnd)+' cả kỳ)')+(close&&close!==cheap?', gần trung tâm nhất là '+close.hotelName+' ('+close.distanceToCenterKm!.toLocaleString('vi-VN')+' km)':'')+(top&&shown.some(x=>stars(x)!==top)?', hạng sao cao nhất là '+best.hotelName+' ('+top+' sao)':'')+'.','Bạn ưu tiên giá, vị trí hay hạng sao?')
  }
  out.summary=lines.join(' ')
  if(cards.length){
    out.roomCards=cards
    const about=await aboutHotels(db,cards.map(x=>x.room.hotelId))
    out.fit=cards.map(x=>cardFit(x.room.id,about.get(x.room.hotelId),reasons.get(x.room.id)??[],[]))
    offerCards(out,cards)
  }
  if(await phase('VALIDATING'))await phase('DONE',async tx=>{if(cards.length)await keepCards(tx,t,out);await closeTurn(tx,t.id,out,'service-v1')})
  return true
}
