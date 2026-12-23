# Navigation · SL04 Owner UX §80–81

Theo [Component Contract](Component_Contract.md) và Screen_API_Mapping v1.1. D02 đã được Owner duyệt, ưu tiên hơn quy tắc cũ về bottom tabs.

| Tab active | Hiện bottom navigation | Header |
| --- | --- | --- |
| Tìm phòng | S01, S02–S05 | AppHeader ở S01, StackHeader ở màn con |
| Trợ lý | S15 | AppHeader |
| Thông báo | S22 | AppHeader |
| Tài khoản | S08, S09, S10, S14 | AppHeader ở S08, StackHeader ở màn con |

Thứ tự trong bảng là thứ tự bốn tab. S08 /account là gốc. Khách chỉ thấy lời mời đăng nhập. Sau khi xác thực, Đã lưu và Đã đặt mở hai phân đoạn của S09. Back từ S09 về S08. Chạm Tài khoản khi đang trong nhánh này trở về S08. Đổi sang tab khác rồi quay lại khôi phục màn con theo generation. S14 mở từ S10 quay về kỳ liên kết. Từ danh sách, kết quả hoặc link trực tiếp, Back về S09 Đã đặt. Không truyền dữ liệu riêng qua URL.

S11, xác thực và giao dịch tập trung ẩn thanh tab. O01, O06, O07 và auth gate dùng Modal, không thao tác xuyên nền. S11 dùng cùng kiểm tra thay đổi cho Back trên header và Android. Rời màn hình không xóa nháp đã ghi. O07 chỉ về S09 sau ACK xóa thành công.

Giữ Expo Router và Redux hiện tại. Đổi tab giữ nhánh tìm kiếm, bộ lọc, kết quả và lựa chọn. Nhớ vị trí cuộn trong phiên khi nội dung sẵn sàng, S10 theo ID, phân đoạn S09 theo generation. S10 tải lại và kiểm tra quyền. Khi mở link lỗi cho phép về danh sách. Chuyển chủ động từ kỳ sang tìm lại vẫn áp dụng context của kỳ. Không cam kết khôi phục vị trí pixel sau đổi cỡ chữ, dữ liệu hoặc khởi động lại.

## SL04 · Quote và booking

S04 và S05 mở báo giá theo một phòng. Khách qua đăng nhập, quay lại theo intent còn hợp lệ. S12 /quotes/[id] và S13 /booking-result ẩn tab. S12 Back về tìm phòng, S13 về S09 Đã đặt. S09 có thẻ khôi phục khi journal chưa rõ kết quả. S10 mở booking liên kết. S14 /bookings/[id] giữ tab Tài khoản. O08 dùng ConfirmDialog trên S14. Chỉ truyền ID khi đổi route. Không đưa khóa hoặc nội dung giao dịch vào URL.

SL04 F02 · Khi lấy lại báo giá, S12 có thể mang thêm ID previous để đọc đối chiếu cùng UID. Chỉ quote mới cho phép xác nhận lại. Hết phòng hoặc bị từ chối có đường về tìm phòng giữ tiêu chí. S09 Đã đặt tự tải lại danh sách booking độc lập.

§78 · Khi S12 báo hết phòng, Tìm phòng khác mở thẳng S02 với các tiêu chí đang có. Bỏ kết quả cũ và tải trang đầu. Không tự nới điều kiện. Nếu lỗi mạng, Thử lại dùng cùng nhu cầu.
