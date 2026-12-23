# Component Contract · GATE 1 §84

Bổ sung 07_References/Design/Component_Contract.md của Implementation Final v1.1. §84 chỉ hiện tab ở S01, S15, S22 và S08.

- AppHeader ở S01, S08, S15, S22 chỉ có TraVi. S01 đặt chữ trắng trên hero. StackHeader dùng Back bên trái và tiêu đề ngắn ở màn con.
- BottomNavigation có bốn vùng bằng nhau, icon và nhãn, selected, nền brandTint bo tròn quanh icon active. Dùng safe area của Shell. S08 giữ /account, avatar và email theo phiên, Đã lưu và Đã đặt sau hồ sơ, quyền, cài đặt mô phỏng, trợ giúp và xác nhận đăng xuất. Không hiển thị dữ liệu riêng cho khách.
- S14 hiển thị thời điểm đồng bộ thành công và nút refresh có nhãn, phản hồi tải và đường phục hồi. Hủy đặt phòng dùng brand khi được phép. Dùng contextAndDisabledSurface khi bị chặn, hiển thị lý do từ server. Ẩn khi đã hủy hoặc kết thúc. Từ chối giữ Tìm phòng khác. O08 giữ Giữ đặt phòng và Xác nhận hủy màu danger, kiểm tra version, quyền và journal như trước.
- S01 cùng trạng thái expanded cho nhãn, trường và trợ năng. ScopeLabel hiển thị kỳ đích và Tìm riêng. Trên S10 mỗi SavedRoomItem có tên, ảnh, khách sạn, trạng thái, chi tiết, báo giá hoặc đặt thêm và nút bỏ có xác nhận. Xem [mapping §84](GATE1_84.md).
- D02. Xem [quy tắc điều hướng](Navigation.md). Mục tiêu chạm từ 48 dp, co dòng cho chữ lớn, giữ safe area và cuộn tới hành động cuối.
- D03. RoomCard chứa Lưu và CompareToggle trong cùng hàng có thể xuống dòng. Checkbox công bố trạng thái chọn. Card phòng tại S03 cũng hiển thị cảnh báo tại chỗ khi chọn phòng thứ tư. S05 giữ cấu trúc Comparison Matrix và nút Bỏ chọn outline.
- D04. SavedRoomItem dùng cho O06 kể cả replay và S10. Chỉ dùng ảnh catalog khi roomId và imageId khớp. Lưu tên, khách sạn và ID ảnh trong metadata riêng theo UID và generation. Không ghi binary hoặc đổi body mutation. Cache cũ có tên vẫn đọc được, dùng placeholder khi thiếu ảnh hoặc khách sạn.
- D05. Recheck chỉ theo candidatesNeedRefresh. Dùng warning trên warningTint, chữ Cần kiểm tra lại và giải thích. Tìm lại theo kỳ này để xác minh từng phương án. Không cộng giá các phòng thay thế.
- D06. ConfirmDialog là Modal native. Hủy quay lại dữ liệu cũ. Khóa thao tác khi chờ ACK. Lỗi xóa giữ dialog với thông báo và cho phép gửi lại cùng key. Không bỏ qua booking guard, CAS hay transaction.

## SL04 · Transaction review

StackHeader và SavedRoomItem dùng lại ở màn báo giá và chi tiết. Summary lấy số tiền từng đêm và tổng từ snapshot. Consent có vai trò checkbox, trạng thái checked và disabled. Action xác nhận duy nhất nằm sau chính sách trong vùng cuộn. Khi gửi giữ nguyên thẻ nền, chặn thao tác lặp. O08 dùng ConfirmDialog với version đã trình bày. Trạng thái chữ đi cùng màu và thời điểm từ máy chủ. Xem [báo cáo](SL04.md).
