const vi:Record<string,string>={
 'home.quoteResume':'Đã quay lại báo giá mẫu. Cần kiểm tra lại giá và tình trạng phòng.',
 'nav.notifications':'Thông báo','nav.home':'Tìm phòng','nav.stays':'Kỳ lưu trú','nav.chat':'Trợ lý','nav.account':'Tài khoản',
 'home.title':'Anh muốn nghỉ ở đâu?','home.place':'Đà Lạt','home.in':'Nhận phòng','home.out':'Trả phòng',
 'home.guests':'Số khách','home.money':'Ngân sách toàn kỳ (₫)','home.sync':'Lưu nhu cầu','home.done':'Đã đồng bộ nhu cầu.',
 'home.rooms':'Phòng tham khảo','home.fixture':'Dữ liệu mẫu · Chưa kiểm tra giá và phòng trống',
 'home.limit':'Chọn tối đa 3 phòng','home.save':'Lưu kỳ nghỉ','home.quote':'Xem báo giá',
 'home.resume':'Đã trở lại lựa chọn. Cần kiểm tra lại phòng và giá trước khi tiếp tục.',
 'home.future':'Chức năng này đang dùng dữ liệu mẫu. Chưa tạo giao dịch.',
 'auth.login':'Đăng nhập','auth.new':'Tạo tài khoản','auth.email':'Email','auth.password':'Mật khẩu',
 'auth.invalid':'Kiểm tra email và mật khẩu (tối thiểu 6 ký tự).','auth.duplicate':'Email đã được đăng ký.',
 'auth.gate':'Đăng nhập để tiếp tục','auth.reason':'Nhu cầu và các phòng đã chọn sẽ được giữ lại.',
 'auth.expired':'Phiên đã hết hạn. Vui lòng đăng nhập lại.','auth.guest':'Bạn đang xem với tư cách khách.',
 'auth.logout':'Đăng xuất','auth.confirm':'Đăng xuất khỏi thiết bị này?','auth.pending':'Đã thoát trên máy. Chưa xác nhận hủy liên kết thông báo.',
 'auth.local':'Chỉ dùng tài khoản thử nghiệm cục bộ.','common.wait':'Đang xử lý…','common.back':'Quay lại',
 'common.retry':'Thử lại','common.cancel':'Hủy','common.offline':'Không thể kết nối. Bạn vẫn có thể sửa bản nháp.',
 'common.fixture':'Cần bản phát triển dùng Firebase Emulator.','common.error':'Chưa thể hoàn tất. Vui lòng thử lại.',
 'home.missing':'Nhu cầu không còn khả dụng. Lưu lại để tạo bản mới.',
 'home.invalid':'Kiểm tra ngày, số khách và ngân sách.','home.apply':'Áp lại bản nháp','home.latest':'Dùng bản mới',
 'home.stale':'Nhu cầu đã thay đổi ở nơi khác. Chọn bản muốn dùng.','home.date':'YYYY-MM-DD'
}
const resources:Record<string,Record<string,string>>={vi}
export const t=(key:string,locale='vi')=>resources[locale]?.[key]??vi[key]??vi['common.error']
export const vnd=(value:number)=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(value)
export const localDate=(day:string)=>day.split('-').reverse().join('/')
export const timestamp=(iso:string)=>new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(iso))
