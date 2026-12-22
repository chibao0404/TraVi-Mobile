# Component Contract · SL03 Owner UX delta

Bổ sung 07_References/Design/Component_Contract.md của Implementation Final v1.1. D02 bên dưới thay thế riêng quy tắc chỉ hiện tab ở màn gốc. Giữ nguyên các điều khoản khác.

- D01. AppHeader dùng TraVi bên trái và Tài khoản bên phải. Ở S01, variant hero đặt TraVi trắng và pill Tài khoản trên ảnh, phía trên headline. S09, S15 và S22 căn theo hai lề nội dung. Di chuyển nút nổi DEV trên fixture riêng, không bù padding trong app. StackHeader dùng một nút Quay lại bên trái và tiêu đề co giãn. Dùng icon, typography và màu từ ui.tsx và tokens v1.2.
- S08 giữ /account và Back theo điểm mở. Avatar lấy chữ đầu từ email phiên hiện tại. Chỉ hiện email và các nhóm riêng tư khi đã đăng nhập. Cài đặt thông báo mô phỏng, không đổi quyền. Xác nhận đăng xuất bằng ConfirmDialog.
- D02. Xem [quy tắc điều hướng](Navigation.md). Mục tiêu chạm từ 48 dp, co dòng cho chữ lớn, giữ safe area và cuộn tới hành động cuối.
- D03. RoomCard chứa Lưu và CompareToggle trong cùng hàng có thể xuống dòng. Checkbox công bố trạng thái chọn. Card phòng tại S03 cũng hiển thị cảnh báo tại chỗ khi chọn phòng thứ tư. S05 giữ cấu trúc Comparison Matrix và nút Bỏ chọn outline.
- D04. SavedRoomItem dùng cho O06 kể cả replay và S10. Chỉ dùng ảnh catalog khi roomId và imageId khớp. Lưu tên, khách sạn và ID ảnh trong metadata riêng theo UID và generation. Không ghi binary hoặc đổi body mutation. Cache cũ có tên vẫn đọc được, dùng placeholder khi thiếu ảnh hoặc khách sạn.
- D05. Recheck chỉ theo candidatesNeedRefresh. Dùng warning trên warningTint, chữ Cần kiểm tra lại và giải thích. Tìm lại theo kỳ này để xác minh từng phương án. Không cộng giá các phòng thay thế.
- D06. ConfirmDialog là Modal native. Hủy quay lại dữ liệu cũ. Khóa thao tác khi chờ ACK. Lỗi xóa giữ dialog với thông báo và cho phép gửi lại cùng key. Không bỏ qua booking guard, CAS hay transaction.

## SL04 · Transaction review

StackHeader và SavedRoomItem dùng lại ở màn báo giá và chi tiết. Summary lấy số tiền từng đêm và tổng từ snapshot. Consent có vai trò checkbox, trạng thái checked và disabled. Action xác nhận duy nhất nằm sau chính sách trong vùng cuộn. Khi gửi giữ nguyên thẻ nền, chặn thao tác lặp. O08 dùng ConfirmDialog với version đã trình bày. Trạng thái chữ đi cùng màu và thời điểm từ máy chủ. Xem [báo cáo](SL04.md).
