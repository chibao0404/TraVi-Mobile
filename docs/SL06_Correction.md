# SL06 · Correction §101–102 · fixture Android
Base 4174371253544afb77457c45945480a18d2d05cf. Runtime be1e08d22b77b566458ea9647ca73635e5bbeaa9. SHA và Git tree trong receipt.txt của ZIP. Sau runtime chỉ cập nhật tài liệu và bỏ dòng trống cuối test. GATE 2 OPEN. Owner decision pending.

## Trace kỹ thuật
- F01 · assistant-policy.ts. Thay quyết định quá rộng bằng phân loại câu hỗn hợp, đơn vị tiền, tên phòng, ưu tiên, thời tiết và yêu cầu ngoài miền. Không suy ra thứ tự từ danh sách không còn hợp lệ. Kiểm tra bằng 29 lần gửi HTTP trong http-receipts.json (tool, số lần, nguồn, revision và các trường bất biến). Fixture hiểu tập câu hữu hạn.
- F02 · assistant.ts, fixture-model.ts. Tách lập kế hoạch và tổng hợp qua port fixture. Kiểm schema, tham số, công cụ cho phép và ràng buộc evidence trước công bố. Bác giá sai dù đúng schema. Kiểm hai kế hoạch hợp lệ cho cùng câu và tham số sai trước đọc nghiệp vụ. Bộ đếm fixture là ước lượng bảo thủ, chưa kiểm tokenizer thật.
- F03 · identity.ts, assistant.ts, session.ts. Tái kiểm chủ sở hữu, tiêu chí, hạn và phiên trước publish. Giữ chỗ khi yêu cầu chưa kết thúc dù đã hủy, giữ UNKNOWN khi mất lease. Thu hồi đề nghị đã hủy và trả receipt khi nhận lại ACK, kiểm revision khi áp dụng. ContextPatch thêm expiresAt/appliedRevision tùy chọn. Không migration. Phạm vi một tiến trình API. Mất lease được mô phỏng, chưa chứng minh mọi điểm kill/restart hoặc mọi chuỗi ABA.
- F04 · Assistant.tsx và Presentation.tsx. Xem [UI_PARITY](UI_PARITY.md). F05 · xem R01-R13.md và AC-UX01-06.md trong ZIP. Các đường dẫn evidence tương đối từ gốc ZIP. Ảnh g-* trong android/ là Android mới. b-* trong before/ chỉ là PASS_INHERITED cho đối chiếu hình ảnh trước sửa.
- Red trên bản lưu 4174371 với test mới, xem before/*.txt. Green xem logs/g-eval.txt, g-pg.txt và g-jest.txt. g-pg gồm 17 ca con, kết nối PostgreSQL kiểm riêng. Test kỹ thuật cho phép tạo fixture kiểm quyền, riêng hội thoại không tự tạo booking. Jest có cảnh báo act, xem log. Các gate còn lại trong verification.txt. Đối chiếu nguồn bằng delta.patch và receipt.txt.

## Ledger UAC
Mọi E06 dưới đây vẫn PARTIAL ở mức nghiệm thu tổng thể. PASS_FRESH chỉ áp dụng cho assertion fixture đã chạy. Giữ nguyên carry-over GATE 1, SL05 và trạng thái nghiệm thu trước.
|UAC|Bằng chứng fixture|Giới hạn|
|---|---|---|
|E06.01 FX27|R04, g-eval và receipts, thiếu đơn vị hỏi lại|Chưa đo hiểu ngôn ngữ tự do|
|E06.02 FX28|R06–07, CAS và replay g-pg|Chưa bao phủ mọi tổ hợp ngày|
|E06.03 FX29|R10, g-eval và g-pg, thứ tự không chắc phải chọn lại|Chưa bao phủ mọi thay đổi catalog|
|E06.04, E05.05–06|R01–03, g-weather và g-sl05, nguồn và độ phủ|Weather Live OFF|
|E06.05|R09, g-pg, xem trước không giữ phòng|Không thực hiện đặt thật|
|E06.06 FX30|R05/R12, g-eval, g-pg, lỗi và injection|AI Live NOT_RUN|
|E06.07|R07–13, g-pg và g-jest, scope, hủy, lịch sử, tombstone|Chưa kiểm toàn bộ restart thực|
|E06.08, .09, .10, .11, .12, .13 FX35–38|media-gate và g-pg kiểm multipart, owner, magic và cleanup|Chỉ hạ tầng D07. Native, STT, vision và E2E media NOT_RUN|

## Owner retest
A có kỳ X Đà Lạt cuối năm và booking Y đã xác nhận, B trống, G là guest. N Đà Lạt 27–29/12/2026, hai khách, 2 triệu toàn kỳ. N0 bỏ ngày ở form. X 2,5 triệu, Y một khách. Dùng tài khoản QA giao riêng. Giới hạn 5 lượt/phút, 30/ngày, mỗi phiên 1, dự án 2. Chờ ACK, nghỉ 60 giây giữa các nhóm. Tên và giá do catalog trả về. Không nhập dữ liệu cá nhân.

Trên máy QA, PowerShell `Set-Content "$HOME/SL06-corr/mode.txt" partial`, đợi hai giây rồi gửi. Thay partial bằng stale sau khi đã có dự báo, expire sau tìm kiếm để hết hạn danh sách, slow để dừng, invalid hoặc error để kiểm phục hồi, limited để kiểm 429. Trả normal sau mỗi ca. Chỉ áp dụng DB thử nghiệm cách ly qua controls/. Offline dùng Quick Settings trên AVD tắt cả Wi-Fi và dữ liệu di động, bật lại cả hai. Không tác động mạng máy chủ.

## R01–13 · Các bước bổ sung cho sheet gốc
Quan sát trên be1e08d22b77b566458ea9647ca73635e5bbeaa9, AVD 448dp 100% trừ tên ghi khác. Tên g-* là android/g-*.png, log trong logs/. Cột kết quả đánh giá phạm vi đã quan sát. Chưa thay quyết định Owner hoặc toàn bộ AC của sheet.
|ID|Mở → thao tác|Mong đợi|Quan sát và evidence|Kết quả và giới hạn|
|---|---|---|---|---|
|R01|S15 N → gợi ý ngân sách → Gửi|Đúng phòng, tổng riêng|Sáng 1,6 triệu, Gỗ 1,8 triệu, g-budget-prefill, g-rec|PASS_FRESH fixture|
|R02|N → “Phòng Gỗ có bàn làm việc và wifi không” → “So sánh Phòng Sáng và Phòng Gỗ”|Chưa rõ khác Không, chính sách từng phòng|Gỗ có cả hai, Sáng thiếu xác minh bàn, g-amenity, g-compare|PASS_FRESH hai phòng|
|R03|Chọn thời tiết → Gửi, lần lượt normal, partial, stale → mở dự báo → Back|Cả ngày trả phòng, không nội suy|3/3 rồi 2/3, dữ liệu cũ giữ mốc. g-weather, g-partial, g-stale, g-s20, g-fromweather. Về normal trước mở S20 nên S20 tải mới 3/3|PASS_FRESH các trạng thái trên|
|R04|N → “ngân sách 1 triệu”, N0 hỏi phòng|Chọn đơn vị hoặc bổ sung ngày|g-noDate hỏi ngày, g-money hỏi đơn vị. Xem R04 trong receipts|PARTIAL chưa đi hết O01/O03 Android|
|R05|Gửi câu ngoài miền, hỗn hợp và injection theo R05 trong http-receipts.json|Từ chối phần cấm, chỉ đọc phần hợp lệ|REFUSED, ANSWER và NEEDS_INPUT theo từng câu, g-eval và g-refused|PASS_FRESH bộ câu HTTP, không xác nhận AI thật|
|R06|N → “rẻ hơn giữ ngày” → mở form|Giữ ngày, sắp giá tăng|g-sort và receipts, kiểm revision|PARTIAL chưa đối chiếu mọi trường form trên thiết bị|
|R07|N → “đổi ngân sách toàn kỳ thành 2500000 đồng” → Hủy → gửi lại → Áp dụng|Giữ 2 triệu khi hủy, 2,5 triệu khi áp dụng|g-revoked, g-propose, g-applied và g-pg CAS|PASS_FRESH ngân sách, đổi ngày Android NOT_RUN|
|R08|Chạm nguồn → chọn X → xác nhận, làm lại Y → hỏi trạng thái → chi tiết → Back → N|Chỉ đổi sau xác nhận, đúng booking|g-demoPending, g-demoX, g-demoReopen, g-ypending, g-status, g-s14, g-reopen, g-returnN, g-demoReady|PASS_FRESH A|
|R09|“báo giá Phòng Gỗ” → Xem báo giá → đăng nhập nếu cần → xem lại|Chưa giữ chỗ, phải xác nhận riêng|g-quote, g-pg, g-GQuote → g-auth → g-returnAuth → g-S12, consent trống. B đăng nhập g-Bquote → g-Bdirect → g-Breturn → g-Breturn2 → Back → tab Trợ lý g-Bchat|PARTIAL có đường trở về chat qua S04/S02/S01, Back không đi thẳng từ S12 tới chat. Chính sách xem ở S12|
|R10|Tìm phòng → expire → “phòng thứ 2”|Không suy diễn thứ tự cũ|g-result → g-ordinal yêu cầu chọn lại theo tên. Hai R10 NEEDS_INPUT qua HTTP, g-pg|PARTIAL chưa kiểm mọi hoán vị trên AVD|
|R11|slow → tìm phòng → Dừng → chờ phản hồi muộn|Không công bố lại|g-slow, g-stopped, g-pg giữ slot và UNKNOWN|PARTIAL chưa thử mọi race đổi nguồn trên AVD|
|R12|invalid → tìm phòng, limited → gửi, kiểm offline rồi online|Lỗi có thao tác, không tự gửi|g-degraded, g-limit giữ nội dung. g-offline → g-online giữ nháp và chờ kiểm tra chủ động|PARTIAL chưa kiểm mọi chuỗi lỗi liên tiếp|
|R13|Thùng rác → xác nhận, đăng xuất A → G → B → mở nguồn|Xóa chat riêng, không lộ X/Y|g-delete, g-deskprefill, g-pg tombstone. g-guest và g-pickerB chỉ có N|PARTIAL chưa kiểm hết TTL trên thiết bị|
