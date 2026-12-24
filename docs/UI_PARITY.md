# UI_PARITY · Impeccable manual · §102
Runtime be1e08d22b77b566458ea9647ca73635e5bbeaa9. Đường dẫn tính từ ZIP. refs/ chứa ảnh Owner và bốn board TraVi_SL06_Response_01…04, html.png là concept. before/b-* từ 4174371 chỉ dùng đối chiếu. Sau sửa dùng android/g-*.png AVD Android, 896×1994 px ở 2×, 448dp chữ 100% trừ tên ghi khác. Không dựng lại ảnh sau bằng HTML.

|Finding / AC|Trước → concept|Thao tác và kỳ vọng|Quan sát sau sửa|Đánh giá|
|---|---|---|---|---|
|F04.1 UX01|S15-before → S15-approved|Chạm thẻ để mở O11, phân biệt N/X/Y|g-welcome, g-scope, g-demoX, g-y, g-top200. Pin, nhãn đậm, metadata dịu, chevron phải, chữ tự xuống dòng|PARTIAL chưa chạm mọi điểm thẻ ở mỗi cỡ|
|F04.2 UX02|b-empty → S15-approved|Mở chat trống, cuộn tới gợi ý, gửi|g-welcome, g-empty200-320, g-actions200, g-rec. Sparkle, câu hỏi và hướng dẫn thay tiêu đề ngắn. Không lặp welcome trong thread|PASS_FRESH mẫu A|
|F04.3 UX03|S15-before → S15-approved|Chọn từng hàng, xem nội dung trước Gửi|g-budget-prefill, g-deskprefill, g-weatherprefill → g-rec, g-desk, g-weather. Icon đầu dòng, chữ căn trái, chevron. HTTP UX03 đọc đúng công cụ|PASS_FRESH N|
|F04.4 UX04|O11-before và b-o11 → O11-approved|Chọn X/Hủy rồi xác nhận X, Y, mở lại, trở về N|g-scope, g-cancel, g-demoPending, g-demoX, g-demoReopen, g-ypending, g-yopen, g-reopen, g-returnN. Radio trái và viền nhấn thay pill. Booking hiển thị mã thật thay tên minh họa|PARTIAL danh sách ba nguồn, chưa stress nhiều trang và lỗi tải|
|F04.5 UX05 UI02|b-rec, b-amenity → 01|Gợi ý và tiện nghi|g-rec, g-amenity. Ảnh theo phòng, giá riêng, CTA và bằng chứng bàn/Wi-Fi|PASS_FRESH hai kiểu|
|F04.5 UX05 UI03|b-compare, b-weather → 02|Đối chiếu và dự báo|g-compare có chính sách và Chưa rõ. g-weather, g-partial, g-stale hiển thị chính xác độ phủ và nguồn|PASS_FRESH hai kiểu|
|F04.5 UX05 UI04|b-ordinal, b-diff → 03|Hỏi rõ và đổi tiêu chí|g-money hỏi đơn vị, g-propose hiện trước/sau, g-revoked và g-applied chứng minh hai nhánh|PASS_FRESH hai kiểu theo ngân sách|
|F04.5 UX05 UI05|b-quote, b-degraded → 04|Xem trước và phục hồi|g-quote giá tham khảo, chưa giữ chỗ, chính sách chi tiết ở luồng báo giá. g-degraded cảnh báo inline, có đường về tìm phòng|PASS_FRESH hai kiểu hiển thị|
|F04.6 UX06 UI01/06/07|b-keyboard → S15-approved, O11-approved và bốn board|Kiểm composer, Back, chờ, lỗi, hủy và chữ lớn|g-realkeyboard, g-slow, g-stopped, g-limit, g-delete, g-s14, g-reopen và ma trận dưới|PARTIAL giới hạn bên dưới|

## Audit
Ma trận g-{empty,long,picker,ime}{100,200}-{320,360,390,430}.png. Số đầu là % chữ, số sau là chiều rộng dp. Đặt cỡ chữ trước khi mở Trợ lý do Android tái tạo Activity. Loại lượt đầu mở nhầm Kết quả. Chữ lớn cần cuộn tiêu đề và danh sách. Xem g-actions200. Phím ảo làm vùng đọc ngắn ở 320dp, ô nhập vẫn trên tab. Đối chiếu cấu trúc, độ tương phản thị giác, khoảng thở, turn, chiều cao vùng chạm theo style. Chưa đo tự động mọi hitbox 48dp và tỷ lệ tương phản. Nút DEV di động của dev client có thể che một phần nhãn Tài khoản trong ảnh long200 và ime200 do vị trí kéo thử. Đã đưa lên trên trước bàn giao. Không thêm overlay sản phẩm. Chưa kiểm toàn bộ biến thể trên mọi kích thước. TalkBack, máy thật, iOS NOT_RUN. Owner quyết định nghiệm thu cuối.
