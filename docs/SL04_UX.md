# SL04 · Owner UX Correction §80–81

WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN · SL05 NOT_STARTED · E04.01–08 PARTIAL.

Owner đã thử nghiệp vụ trên 10dbd4565cea7467361778aba7a54cc32181ad25. Duyệt thiết kế D01–02 chưa phải nghiệm thu bản sửa. Giữ Implementation Final v1.1, 70 UAC và 179 UI states. Bằng chứng trước đây tiếp tục ở [SL01](evidence/sl01.json), [SL02](evidence/sl02.json), [SL03](SL03_Correction.md), [SL04](SL04.md), [§77](SL04_Correction.md) và [§78](SL04_Final.md). Mapping dưới đây chỉ bổ sung phần delta. Không nâng trạng thái UAC hay từng dòng UI.

## Impeccable · critique và audit native

- Trước sửa, nút đọc trạng thái rộng ngang nút hủy, thời điểm sửa booking không nói được thời điểm đọc cuối. Sau sửa, S14 dùng timestamp của truy vấn thành công, nút refresh 48 dp, chữ báo đồng bộ, CTA brand và O08 riêng. Không thay điều kiện hủy, polling, socket, journal hay giao dịch.
- Trước sửa, Account lặp tại header, S09 chiếm tab riêng và S08 chỉ có một đường đến kỳ lưu trú. Sau sửa, [Navigation](Navigation.md) và [Component Contract](Component_Contract.md) quy định một thanh tab chung. S01 giữ ảnh và headline. S08 phân biệt khách với hồ sơ đăng nhập. Truy cập cache chỉ theo phiên hợp lệ.
- Android 16 fixture, font 100% và 130% trên S08/S09/S14/O08. Tab, chữ, vùng chạm và CTA nằm trong safe area ở màn đã quan sát. Header không bù padding DEV. Nút bánh răng là overlay của APK dev. Đổi cỡ chữ khiến dev client nạp lại, phải mở lại màn. Khôi phục 100%. Không đo hiệu năng, không chấm điểm tự động.

## Xác minh

- FAIL trước sửa 5 kiểm thử mới về header, tab và refresh. PASS mới typecheck mobile, Node 38/38, Jest 68/68 (4 suites, runInBand, forceExit, có cảnh báo act). Giữ nguyên ngưỡng polling. Một lần xanh chưa loại trừ rủi ro không ổn định §79.
- PASS Android trong phạm vi quan sát. Bốn tab, guest → đăng ký → S08, hai shortcut, Back S09, S12 và S13 ẩn tab, S13 về Đã đặt. S14 STRICT bị khóa, đổi tab và quay lại, offline hiện dữ liệu cũ, bật mạng rồi Tải lại. Phòng Gỗ cho phép mở O08, Giữ đặt phòng, refresh. S10 → tìm lại → quote liên kết → pending, S10 → S14 → Android Back về S10, xác nhận hủy booking chờ và ẩn CTA sau ACK.
- INHERITED backend từ §78, không chạy lại DB concurrency. NOT_RUN Android TalkBack, mất ACK thật, phục hồi sau process death, REJECTED và hết kỳ, toàn bộ tổ hợp deep link, thời gian chờ 600 giây. BLOCKED iOS E1. Không suy diễn từ fixture sang provider thực. Giữ mọi carry-over trước đây.
- Evidence ngoài Git gồm ảnh, log, SHA và tree, delta và source. Android dùng working tree trước commit với cùng file runtime. Không có ảnh baseline mới, đối chiếu bằng source gốc và red tests.

## Owner retest

1. Từ S08 mở Đã lưu, xem kỳ liên kết và booking đã hủy, Back về đúng kỳ. Kiểm tra Đã đặt độc lập và quay lại qua tab khác.
2. Trên Đã đặt mở Phòng Sáng STRICT. Kiểm tra lý do, icon đồng bộ và CTA khóa. Ngắt mạng bằng panel rồi bấm refresh. Bật mạng, Tải lại.
3. Mở Phòng Gỗ đã xác nhận. Bấm Hủy đặt phòng, chọn Giữ đặt phòng và kiểm tra trạng thái. Chỉ xác nhận hủy nếu muốn trả phòng mẫu.
4. Chọn kịch bản worker trước khi tạo booking mới. Kiểm tra Back S13, thanh tab, tiêu chí tìm kiếm và đối chiếu sau đổi tab. Đưa panel về AUTO_CONFIRM và online sau thử.
