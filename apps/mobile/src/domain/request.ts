export type RequestKind='EARLY_CHECK_IN'|'LATE_CHECK_OUT'|'EXTRA_BED'|'DATE_CHANGE'|'SUPPORT'
export type RequestDraft={bookingId:string,kind:RequestKind,message:string,context:string[]}
export type HotelRequest=RequestDraft&{id:string,status:'OPEN'|'ACCEPTED'|'DECLINED',reply:string|null,createdAt:string,answeredAt:string|null}
export type PartnerRequest=HotelRequest&{hotelName:string,roomName:string,checkIn:string,checkOut:string,guests:number,bookingStatus:string}
export type PriceWatch={id:string,roomId:string,roomName:string,hotelName:string,locationId:string,city:string,checkIn:string,checkOut:string,startVnd:number,lastVnd:number,roomsLeft:number}
export const requestNames:Record<RequestKind,string>={EARLY_CHECK_IN:'Nhận phòng sớm',LATE_CHECK_OUT:'Trả phòng muộn',EXTRA_BED:'Giường phụ hoặc nôi',DATE_CHANGE:'Đổi ngày ở',SUPPORT:'Gặp nhân viên'}
export const requestStatus:Record<HotelRequest['status'],string>={OPEN:'Đang chờ trả lời',ACCEPTED:'Khách sạn đồng ý',DECLINED:'Khách sạn chưa đáp ứng được'}
const problems:Record<string,string>={BOOKING_CLOSED:'Đơn này không nhận thêm yêu cầu loại này.',RATE_LIMITED:'Bạn đã dùng hết số lượt cho phép.',CONTEXT_STALE:'Bản nháp này đã cũ. Bạn nhắn lại cho Trợ lý nhé.',
  VERSION_STALE:'Yêu cầu này vừa được trả lời.',NOT_FOUND:'Không tìm thấy dữ liệu của bạn.',INVALID_INPUT:'Bạn kiểm tra lại nội dung nhé.'}
export const problem=(code?:string)=>problems[code??'']??'Chưa gửi được. Bạn kiểm tra kết nối rồi thử lại.'
/** How the price moved since the guest started to follow it. */
export const priceMove=({startVnd,lastVnd}:Pick<PriceWatch,'startVnd'|'lastVnd'>)=>({down:lastVnd<startVnd,by:Math.abs(lastVnd-startVnd)})
