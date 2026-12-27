import type {Booking} from '../../domain/booking'
import type {Progress} from '../../domain/stay-progress'

const status={PENDING:'Chờ xác nhận',CONFIRMED:'Đã xác nhận',REJECTED:'Bị từ chối',CANCELLED:'Đã hủy'}
/** The status in words. A confirmed booking reads by its stay once that has begun. */
export const statusText=(b:Booking,p:Progress|null)=>p?.phase==='ENDED'?'Đã kết thúc':p?.phase==='STAYING'||p?.phase==='DEPARTURE'?'Đang lưu trú':status[b.status]
export const errors:Record<string,string>={
  QUOTE_EXPIRED:'Báo giá đã hết hạn.',QUOTE_CHANGED:'Giá hoặc chính sách đã thay đổi.',
  QUOTE_USED:'Báo giá đã được sử dụng.',AVAILABILITY_CHANGED:'Phòng không còn trống cho toàn bộ kỳ này.',
  ACTIVE_BOOKING_EXISTS:'Kỳ này đã có đặt phòng đang hoạt động.',
  VERSION_STALE:'Dữ liệu đã thay đổi. Hãy kiểm tra phiên bản mới.',CONTEXT_STALE:'Nhu cầu đã thay đổi.',
  CANCEL_NOT_ALLOWED:'Không thể hủy theo chính sách hiện tại.',NOT_FOUND:'Không tìm thấy dữ liệu của bạn.'
}
