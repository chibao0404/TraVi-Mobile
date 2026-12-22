# SL03 Owner UX · WAITING_FOR_OWNER_REVIEW

Base 714e023054f231c335e43f09a9521bcc55478538. [Component Contract](Component_Contract.md) và [Navigation](Navigation.md) áp dụng sau Implementation Final v1.1. Những entry cũ là lịch sử. Giữ GATE 1 OPEN, E03 PARTIAL và E1–E6. Không mở SL04.

## Impeccable manual · Assessment A trước sửa

- Cao. S11 Back có thể làm mất thay đổi. O07 thay thế chi tiết, làm người dùng mất ngữ cảnh khi xác nhận xóa. Dùng dialog có hành động an toàn trước, giữ S10 và cho thử lại khi lỗi.
- Vừa. Tài khoản trong hero và Back đặt khác nhau làm người mới khó định hướng. Chuẩn hóa header, giữ tab khi duyệt và phân biệt màn tập trung.
- Vừa. Lưu rời khỏi RoomCard. Người so sánh có thể gán nhầm hành động cho phòng bên cạnh. Nhóm hai thao tác trong card, giữ matrix.
- Vừa. Tên phòng đơn lẻ chưa đủ phân biệt ngoại tuyến. O06 và S10 dùng cùng thumbnail và khách sạn. Cảnh báo giá dùng chữ và màu hổ phách kèm hướng dẫn tìm lại.

## Kiểm tra mới

- RED trước sửa trên SL03 component 2 lỗi, 7 đạt. Thiếu dialog và chặn Back. Lần đầu gọi sai vị trí Jest, sau đó dùng Jest tại node_modules gốc. Bốn test account ban đầu dùng tab cũ, nay dùng Back và vẫn kiểm 0–3 lựa chọn.
- PASS tsc --noEmit -p apps/mobile/tsconfig.json. Node --test apps/mobile/sl01.test.mjs apps/mobile/sl02.test.mjs đạt 26. Jest từ apps/mobile với jest.sl01.cjs --runInBand --silent và regex component.test.tsx$|native.test.ts$ đạt 38. Bao gồm auth return, replay chủ động, cache UID, đổi tab, nháp, cancel và retry xóa cùng request.
- PASS Android Travi_Android APK fixture. Ở S01 dùng kỳ mẫu hai khách. Chọn hai phòng, chuyển tab rồi về, xem S05, S03/S04. Lưu từ S05 qua gate, đăng ký local, O06 chờ xác nhận. S10 có đúng hai ảnh. Đổi tab qua trợ lý rồi về S10. Back hệ thống và header hỏi trước khi rời bản sửa S11.
- PASS giảm 2 triệu xuống 1,7 triệu. Hai phương án vẫn hiện với badge. Tìm lại còn phòng 1,6 triệu. Không cộng hai giá. Thử xóa khi mất mạng giữ O07 và báo lỗi. Hủy rồi mở S09/S10 offline còn ảnh, tên và mốc cache. Bật mạng. Tạo riêng Demo-ACK từ một RoomCard rồi xác nhận xóa, S09 còn kỳ hai phòng.
- Impeccable manual Diagnostic Scan 1–5. S09, S10, O07 ở font scale 2.0 xuống dòng và cuộn tới CTA được. Đã trả 1.0. Tương phản warning/tint 6,84:1, brand/trắng 5,71:1, danger/trắng 6,47:1. Kiểm tra code vùng chạm 48 dp và render safe area. Ảnh local, không lưu binary, tái dùng metadata. Lần tải đầu có thêm GET khách sạn khi thiếu cache. Chưa đo hiệu năng. Thanh kết quả sau chuyển tab giữ lựa chọn và vùng danh sách, có dịch dọc nhỏ khi dock xuất hiện. Dev launcher có nút nổi riêng. Đổi font hệ thống có thể tạo lại Activity và về tab tìm kiếm.
- INHERITED từ [correction](SL03_Correction.md) gồm 27 test tích hợp backend và ảnh cũ. NOT_RUN mới cho backend integration, iOS, TalkBack, máy thật, mọi chiều rộng, mất ACK khi lưu trên AVD, race nhiều thiết bị và cold start token hết hạn. Không suy diễn PASS từ bằng chứng cũ.

## Owner retest

1. Mở kỳ hai phòng ở S09. So thumbnail, khách sạn, cảnh báo và CTA. Đổi tab rồi về. Thử S11 với cả hai cách Back, chọn Tiếp tục sửa rồi Rời màn hình.
2. Chọn Tìm lại, kiểm tra ngày và ngân sách. Dùng kỳ mẫu để tìm với 2 triệu. Thử chọn cả hai, chuyển tab và trở lại, xem bảng so sánh và Bỏ chọn. Lưu riêng một kỳ mới để thử xóa.
3. Khi online mở S10. Chọn Xóa rồi Hủy. Tắt Wi-Fi và dữ liệu AVD khi dialog đã mở, xác nhận để thấy lỗi. Hủy, về danh sách, xem chi tiết offline. Khôi phục mạng rồi tải lại. Chỉ xóa kỳ thử sau khi đã xem nội dung.
4. Thử guest cuối cùng bằng đăng xuất, chọn phòng và đăng ký tài khoản fixture mới. Xác nhận O06 không tự lưu. Tài khoản demo cũ không có mật khẩu bàn giao. Không nhập dữ liệu thật.

Runbook theo [SL03](SL03.md). Bằng chứng mới và patch được đóng gói ngoài Git theo SHA. Không push, PR, CI, merge, native rebuild hoặc cloud.
