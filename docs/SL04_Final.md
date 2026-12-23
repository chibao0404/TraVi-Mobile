# SL04 Final Correction · §78

WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN · SL05 NOT_STARTED · E04.01–08 PARTIAL

Base 117ad34da1c955e38f158e0944ac5770f86c89bf. Branch feat/sl04-quote-booking. Android runtime 6bcc2d5ee28bea361a1999e38a1ddcfc7a3176d7. Các commit tiếp theo chỉ thay test và tài liệu. Receipt ngoài Git chứa SHA và tree bàn giao, kiểm chứng delta áp lên base tái tạo đúng tree.

## F01.1

Khi SDK trả undefined trước observer và request tới trước bind, guard ban đầu gọi clear(!uid). Giữ journal tối thiểu cho xác thực lại, vẫn hủy request, vô hiệu generation, xóa cache và draft riêng. Đọc trước xác minh hoặc bằng journal cũ bị từ chối. Nếu SDK đổi thẳng UID khác thì xóa như trước. Logout chủ động vẫn xóa. Không replay tự động.

Node tái hiện CREATE_BOOKING và CANCEL_BOOKING mất ACK, đổi SDK trước observer, request me, bind và xác thực lại. Base trả null cả hai. Sau sửa khôi phục đúng key và payload, chỉ một POST. Kiểm riêng đổi UID, logout, hai 401, phản hồi muộn. Fixture này mô phỏng mất ACK, không tuyên bố tái hiện booking trùng.

## F02.1

Từ S12 chỉ AVAILABILITY_CHANGED chuyển Tìm phòng khác về results. Bỏ dữ liệu phòng và trang cũ, giữ draft, khóa thao tác cũ. Sau boot dùng lại find của S02, đồng bộ context, tải trang đầu, kiểm revision và lọc lại lựa chọn. Không tự nới tiêu chí. Luồng khác giữ điều hướng hiện tại.

Ba test Shell dùng API mock trả hết phòng sau xác nhận. Base về start trong cả ba. Sau sửa về results, nhận danh sách mới không còn phòng cũ, empty hoặc lỗi và retry. Giữ draft và không gửi thêm booking.

## Bằng chứng

- FAIL trước sửa trong sl04-final-before. PASS sau sửa trong sl04-78-focused, gồm 12 Node và 3 ca giao diện chọn lọc, không cộng trùng.
- PASS mới TypeScript và Node 38/38 trong sl04-78-final. Jest đầy đủ lượt cuối sl04-78-suite 62/62, exit 0. Lượt trung gian sl04-78 có lỗi cleanup renderer đã được sửa trong test. Polling PENDING có hai lượt đọc 3 lần thay vì 2, gồm sl04-78-final. Không đổi logic polling hoặc hạ assertion. Lượt đầy đủ cuối và kiểm tra cô lập trên base đều qua. Nguyên nhân dao động chưa được xác định. Giữ log chọn lọc của cả lượt lỗi.
- Android smoke PASS ở phạm vi S01 → S02 → S04 → S12 Phòng Gỗ 27–29/12, 2 khách, ngân sách 2 triệu, tổng 1,8 triệu. Back về kết quả, mở lại S09 và S14 đúng booking đã hủy 04250DCC như lúc bắt đầu. Dùng APK hiện có, Metro fixture 8082 riêng, giữ 8081, DB, Auth, API và worker cũ. Không logout, đặt, hủy hay đổi tồn của Owner. Có tạo context và báo giá fixture khi smoke.
- NOT_RUN trên Android cho SDK mất UID, ép sold-out và lỗi mạng. Đã kiểm thứ tự và trạng thái bằng Node và Jest. INHERITED từ 117ad34 gồm PostgreSQL SL04 14, regression 15, smoke 3. Backend, schema, TTL và dependency không đổi. iOS E1 BLOCKED. Không CI hay tích hợp remote.
- Owner có thể quay về Tìm phòng, chọn Phòng Gỗ và xem báo giá. Nếu có tình huống hết phòng, bấm Tìm phòng khác để kiểm S02 cùng ngày, số khách, ngân sách và bộ lọc. Nếu kết quả rỗng, chỉnh điều kiện có chủ ý. Khi mất kết nối thử lại cùng nhu cầu. Không logout để mô phỏng hết phiên vì logout chủ động xóa recovery.
