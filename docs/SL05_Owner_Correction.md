# SL05 · §92 · Đối chiếu và nghiệm thu cuối

Baseline 8d8b55a0c5c2a1f1c752f345b352d85a3afc8e28, tree 48723242c2a1b9cadaea4207dd5dbb5736945454, feat/sl05-weather-coverage. Runtime 24a11839eedafd289a5059ff66ce9c28ecc6e2c9, tree 7f92b3b1a7707c43256def5ddd0525cfc2a6ba8d. SHA bàn giao và biên nhận trong Verification.txt của ZIP. Không đổi API, worker, schema, native, dependency, live admission hay nghiệp vụ đặt phòng.

## Impeccable manual · d2467a4 · trước sửa

Đối chiếu ảnh FinalCovered, FinalPartial, FinalStale và FinalS03/04/10/14 của bản trước với đề xuất HTML và hai concept Owner. L01 P1 người xem khó nhận ra đang xem kỳ nào, độ phủ lẫn vào phần nguồn, phải đọc chú thích xa dòng để hiểu %, nguồn lặp. L02 P1 bốn điểm vào dùng biểu tượng lịch chung, thiếu ngày và tình trạng đã biết, S04 nằm trước thông tin phòng. Ưu tiên nhận diện kỳ, ngày thiếu, độ mới và cơ hội tải lại. Giữ nguyên hành động đặt và hủy phòng.

## Kết quả và cách thử

Dùng fixture Đà Lạt 27–29/12/2026, 2 khách, 2 triệu. X và Y cùng ngày, Y liên kết Phòng Sáng, Z ba phòng cần kiểm tra. Phiên tạm, không đăng xuất. Đổi mode bằng PowerShell Set-Content "$HOME/SL05-review/mode.txt" partial -Encoding ascii rồi Tải lại. Thay partial bằng full, far, slow, stale hoặc error. Luôn tải full hoặc partial trước stale. Chỉ dùng harness QA cục bộ, không gọi nhà cung cấp.

1. R01 · Tìm phòng → Phòng Sáng → Thời tiết kỳ nghỉ. Thử lại từ khách sạn. Kiểm tra 3/3 gồm trả phòng, 80%, 30%, 20%, không nhiệt độ khi API trả null. Dòng cuối Ít mây theo mã 1. Nhãn mô phỏng và giờ lấy tại Đà Lạt. Back đúng nơi, CTA không bị che.
2. R02 · partial → Tải lại. Phải có 2/3, ngày 29/12 thiếu, không thay bằng 0%. Back thấy thẻ có nguồn và độ phủ. Khi chưa xem chỉ có khoảng ngày và Xem dự báo. Thẻ đọc cache khi render, không tự gọi API, không tự làm mới khi nằm yên.
3. R03 · far hiển thị chưa có dự báo cho kỳ. Mở adb -s emulator-5554 shell am start -a android.intent.action.VIEW -d ie307:///weather com.travi.ie307. NO_DATE có nút về tìm phòng rồi chạm ngày để mở lịch. S10 sửa qua S11, booking chỉ đọc.
4. R04 · partial → error trên cùng Y giữ giờ và 2/3, ghi rõ cũ. Với booking chưa có cache phải hiện Thử lại. Chuyển full rồi thử lại. Thử ngắt mạng AVD sau khi tải, làm mới, bật lại và tải lại. Chỉ lỗi kết nối mới dùng thông báo mất mạng.
5. R05 · đối chiếu GET /api/v1/weather cùng kỳ, nguồn FIXTURE. Không tự điền giờ phát hành, nhiệt độ, tư vấn hoặc bật theo dõi.
6. R06 · Tài khoản → Đã lưu → Y → Thời tiết, sau đó Xem đặt phòng → Thời tiết. So sánh nguồn kỳ và mã đặt, không lẫn X/Y. Thử slow, thoát khi đang tải rồi mở kỳ khác. Back hệ thống và header. Trả full sau khi thử.

## L03 và L04

PASS_FRESH trong phạm vi test. logs/red.txt tái hiện bốn lỗi trước sửa. Nhánh HTTP lỗi và status ERROR bỏ cache, lỗi parse rơi vào nhánh offline. Hiện 429/503 và ERROR đúng hợp đồng giữ snapshot theo định danh, generation, phiên bản, mode, ngày, context và vị trí. Giữ fetchedAt, đánh dấu cũ, không ghi nghiệp vụ. Chặn lỗi auth, JSON hỏng và sai nguồn/kỳ. Không thêm retry nền. logs/jest.txt gồm kiểm tra chuyển từ fresh sang stale và phục hồi. Android Partial → L03-error-cache giữ giờ và 2/3. HTTP 429/503 chỉ inject trong Jest. Không có ảnh Android FAIL trước sửa cho L03. L04 dùng thông báo trung tính và nói rõ bước về tìm phòng.

## Audit Android 16 · Travi_Android 448dp · APK fixture

PASS_FRESH quan sát ảnh after/ so với concept. Covered, Partial, Stale gom trạng thái và thanh độ phủ vào một khối. Ngày thiếu có chữ và dấu gạch. Màu slate/mist riêng, warning dùng token, giữ brand cho tải lại. S03, S04, S10, S14 lần lượt sau thông tin cơ sở, trước tiện nghi, sau tóm tắt và sau chính sách. HotelBack, RoomBack, S10Cached, S14Online xác nhận hiển thị sau khi quay về. S14Back ghi lại thông báo mất kết nối của màn booking sau lần ngắt mạng, tải lại riêng S14 phục hồi. Error, BookingWeather, Offline, Reconnect, Far, Loading, NoDate, NoDateBack, Calendar ghi nhận phục hồi. LargeView, LargeTop, LargeDays, LargeEditor ở 200% cho thấy thẻ khách sạn, hàng ngày, nguồn và lịch xuống dòng, không che nội dung. S20 cho phép cuộn, không thêm tab hoặc nút theo dõi. Touch target theo source thẻ ≥56dp, refresh ≥48dp. Thẻ dùng text thay đổi theo cache và không gán nhiệt độ minh họa. Không đo toàn bộ tương phản bằng công cụ.

## Giới hạn và trạng thái

PASS_FRESH Mobile Node 45/45, Jest 90/90, TypeScript mobile, contracts, no-live. setup-jest là lỗi gọi thiếu config ban đầu. jest-initial ghi 11 lỗi khi hai mock thiếu privateCache. Đã bổ sung Map cho mock, không nới assertion. Còn cảnh báo act của Animated trong SL01. INHERITED baseline backend, PostgreSQL, GATE 1, ảnh before. Không chạy lại suite backend. API fixture và Auth/PostgreSQL riêng đã hoạt động trong QA. PARTIAL kiểm tra chữ 200% trên toàn bộ bốn điểm vào, không chạy lại mọi chiều rộng. NOT_RUN TalkBack, thiết bị thật, live, CI. iOS BLOCKED. Giữ E05.01–06 PARTIAL, mọi carry-over E1–E6 và 28 UAC GATE 1. Không nâng trạng thái nghiệm thu từ phản hồi tổng thể. GATE 2 OPEN · WAITING_FOR_OWNER_REVIEW · SL06 NOT_STARTED.
