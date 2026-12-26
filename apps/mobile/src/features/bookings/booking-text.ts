export const status={PENDING:'Chờ xác nhận',CONFIRMED:'Đã xác nhận',REJECTED:'Bị từ chối',CANCELLED:'Đã hủy'}
export const errors:Record<string,string>={
  QUOTE_EXPIRED:'Báo giá đã hết hạn.',QUOTE_CHANGED:'Giá hoặc chính sách đã thay đổi.',
  QUOTE_USED:'Báo giá đã được sử dụng.',AVAILABILITY_CHANGED:'Phòng không còn trống cho toàn bộ kỳ này.',
  ACTIVE_BOOKING_EXISTS:'Kỳ này đã có đặt phòng đang hoạt động.',
  VERSION_STALE:'Dữ liệu đã thay đổi. Hãy kiểm tra phiên bản mới.',CONTEXT_STALE:'Nhu cầu đã thay đổi.',
  CANCEL_NOT_ALLOWED:'Không thể hủy theo chính sách hiện tại.',NOT_FOUND:'Không tìm thấy dữ liệu của bạn.'
}
