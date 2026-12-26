import type {PrismaClient} from '@prisma/client'
import type {Draft} from './draft-answer.js'
import type {Turn} from './turn-state.js'

export async function readBooking(db:PrismaClient,{ownerId,scope}:Turn,{out,evidence,action,clarify}:Draft){
  const booking=scope.bookingId&&await db.booking.findFirst({where:{ownerId,id:scope.bookingId}})
  if(!booking)clarify('Bạn chọn đặt phòng cần xem trong phần đổi ngữ cảnh nhé.')
  else{
    const labels:Record<string,string>={CONFIRMED:'Đã xác nhận',PENDING:'Đang chờ xác nhận',REJECTED:'Đã từ chối',CANCELLED:'Đã hủy'}
    out.summary=(labels[booking.status]??'Kiểm tra trạng thái')+'. Xem điều kiện hủy trong chi tiết. Mình chưa thay đổi đặt phòng.'
    evidence('BOOKING',booking.id,booking.version,booking.status)
    action('OPEN_BOOKING',booking.id,'Chi tiết đặt phòng')
  }
}
