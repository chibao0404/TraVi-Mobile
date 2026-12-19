# Hợp đồng API và quy ước tích hợp

Phiên bản 1.0.0 • 19/12/2026 • nguồn cấu trúc: `openapi.json`. URL example.test là placeholder, không có dịch vụ đang chạy. JSON Schema dùng OpenAPI 3.1; không tự đổi thành Swagger 2.0. Sinh DTO/client từ contract sau khi chọn toolchain và khóa phiên bản tại GATE 0.

## 1. Danh tính và quyền

Public: danh mục, tìm phòng, dự báo. Session: Firebase ID token hợp lệ của anonymous hoặc registered user, dùng cho context/assistant/media. Registered: Firebase identity có provider email/password đã liên kết; kiểm từ claims/Admin SDK, không nhận `kind` từ client. Nest guard ánh xạ UID sang app_user; service luôn kiểm owner của mọi ID tham chiếu. Cùng UUID không đồng nghĩa cùng quyền.

Email/password được xử lý bởi React Native Firebase; không có API backend nhận password, không đưa password vào RTK cache/log/model. Trước private read/write xác minh token bằng Admin SDK; mutation quan trọng kiểm revoked/disabled theo cấu hình SDK. Token hết hạn: một refresh hợp lệ và retry cùng request key, không lặp vô hạn. 401 yêu cầu đăng nhập; 403 dùng cho cấp quyền, 404 cho tài nguyên không tồn tại hoặc không thuộc owner để tránh tiết lộ nội dung.

Guest được native SDK cấp anonymous identity khi cần context/AI. Public GET vẫn không yêu cầu đăng nhập. Nâng guest thành tài khoản mới bằng link credential nếu khả dụng; đăng nhập tài khoản có sẵn thì giữ bản nháp công khai trên UI, tạo context mới dưới UID mới và kiểm lại kết quả. Không chuyển quyền turn/media/stay của user khác. Đăng xuất registered user xóa toàn bộ dữ liệu riêng trước hiển thị guest.

## 2. Kiểu dữ liệu và envelope

ID production là UUID; ID ROOM-A/CTX-01 là alias fixture, ánh xạ ở seed manifest. Tiền là integer VND an toàn với JavaScript (0..2^53−1), không float; SQL bigint được serializer kiểm giới hạn trước đổi sang number. Ngày `YYYY-MM-DD` là ngày địa phương tại destination; timestamp RFC3339 UTC; timezone IANA do server catalog trả. JSON không biết thì null, không dùng chuỗi rỗng hoặc số 0 thay unknown.

Response thành công: `requestId,data,version,sourceTime`. Version là revision tài nguyên đơn hoặc null khi collection; `sourceTime` là lúc server dựng response, không thay fetchedAt của nguồn weather/price. Error: `requestId,error{code,message,retryable,retryAfterMs,fieldErrors}`. Client switch theo code, không parse message. HTTP 200 với items rỗng là empty; không trả empty để che lỗi.

JSON body reject unknown fields. String trim/Unicode normalize theo NFC trước validate; không tự sửa ngày, tiền, địa điểm. Parse strict ISO date, checkOut > checkIn, checkIn không trước ngày hiện tại ở điểm đến khi tìm/quote mới; booking lịch sử vẫn đọc được. Số khách 1–20 là giới hạn kỹ thuật v1 và luôn ≤ room capacity. Khoảng ngày v1 tối đa366đêm theo runtime profile, vượt cap trả INVALID_INPUT, không tự cắt ngắn kỳ. Một booking chứa một loại phòng, một đơn vị phòng; multi-room không thuộc baseline này. Ngân sách là tổng toàn kỳ, nullable khi chưa đặt hard budget. Ngân sách mơ hồ phải làm rõ. Media/text giới hạn theo runtime profile.

`mandatory` là thuộc tính yêu cầu true, phải có nguồn CATALOG_VERIFIED; unknown hoặc chỉ quan sát không đạt. `preferences` cho phép true/false, mềm, có provenance. Trong public GET, preferences là tên những thuộc tính mong muốn true; ứng dụng dùng POST /contexts/{id}/search để truyền đầy đủ context. Sort PRICE_ASC không đồng nghĩa tự giảm budget. Không cho duplicate thuộc tính hoặc mandatory xung đột preference false.

## 3. Revision và pagination

Context PATCH gửi toàn bộ criteria/scope cùng expectedRevision; backend CAS revision hiện hành. Form lưu nháp local trước khi ACK; đồng bộ xong mới dùng revision server. 409 CONTEXT_STALE: refetch, giữ local draft cho user chọn áp lại; không merge mù. Stay revision và booking version là hai bộ đếm riêng, không dùng thay contextRevision. Các ID scope phải tồn tại/cùng owner; roomId/imageId/version phải tương ứng. Context đổi scope cũng tăng revision, tránh Q&A trả nhầm phòng.

Danh sách stay/bookings/notifications dùng cursor opaque với createdAt/updatedAt + id, thứ tự descending, limit mặc định20 tối đa50. Cursor phải được server xác minh integrity bằng thư viện chuẩn hoặc tra cursor state server; không tin các giá trị client chỉnh. Search dùng tập kết quả đóng băng theo fingerprint gồm criteria/sort/catalog snapshot; trả tối đa20/trang và resultSetId TTL5 phút. Cursor không áp được cho query/revision mới. Snapshot không giữ tồn. Kết quả AI chỉ tham chiếu danh sách thuộc fingerprint/context hiện hành; “thứ hai” theo display order của trang đang hiển thị, không index trong kết quả cũ.

## 4. Retry, idempotency và cancellation

Các POST tạo stay/quote/booking, cancel và DELETE stay yêu cầu Idempotency-Key. Key gắn owner+operation, không phải một key dùng cho mọi nút. request hash từ normalized body + operation + targetId; giữ nguyên key/payload qua retry. Với terminal result, kiểm hash trước kiểm lại version và trả nguyên result đã commit. Cùng key khác payload →409 IDEMPOTENCY_CONFLICT. Replay cancel không release lần hai. New key cùng quote đã dùng →409 QUOTE_USED với UI dẫn đọc booking hiện hữu theo owner; không tạo booking mới.

Booking create/cancel ghi request_key trong cùng transaction với domain mutation. Request đang chạy có thể chưa thấy ngoài transaction: lookup 404 chỉ có nghĩa chưa có kết quả quan sát được. Client giữ UNKNOWN, tra lại hoặc gửi cùng payload/key; không tự sinh key mới. Lock contention có thể trả 409 REQUEST_IN_PROGRESS với retryAfterMs. Request key cho booking/cancel giữ cùng vòng đời dữ liệu demo, không TTL24 giờ rồi cho phép duplicate. Các key khác giữ ít nhất7 ngày, tombstone ngăn tái sử dụng trong kỳ test.

Turn/media dùng client UUID turnId/requestId làm khóa intent; so owner+payload hash, kể cả digest file đã normalize. Replay trả trạng thái đã có, không gọi model lần nữa. ID là toàn cục nhưng API trả404 nếu chủ khác. DELETE turn/media đánh dấu cancel và dọn file; không hứa nhà cung cấp dừng tính phí. Media GET polling2 giây foreground; deadline text 35 giây/media 60 giây; hết deadline trạng thái FAILED/DEGRADED, không treo PROCESSING vĩnh viễn.

## 5. Multipart

Một part `metadata` có Content-Type application/json và đúng schema *Metadata; part `file` là binary. Client dùng FormData/Blob theo SDK; server parse metadata rồi validate. FIND_SIMILAR_ROOM bắt buộc file, roomId/imageId/imageVersion=null; ROOM_IMAGE_QA bắt buộc roomId/imageId/version và không có file. Không nhận arbitrary URL. TRANSCRIBE bắt buộc một audio; language=vi. Quota/type/bytes/pixels/duration kiểm trước inference. POST trả202 resource state PROCESSING; GET phục hồi, DELETE hủy. UUID resource = requestId. Với request malformed, chưa tạo media resource thì trả4xx ngay.

## 6. Các lỗi trọng yếu

| HTTP/code | Tình huống | Phục hồi UI |
|---|---|---|
|400 INVALID_INPUT|Schema, ngày/khách/ID query sai|Giữ trường đúng, focus lỗi|
|401 AUTH_REQUIRED|Token thiếu/hết hiệu lực|Refresh một lần hoặc login/returnTo|
|403 REGISTERED_REQUIRED|Anonymous muốn lưu/đặt/watch|Cổng login giữ nháp|
|404 NOT_FOUND|Không tồn tại/không thuộc owner|Không tiết lộ tài nguyên|
|409 CONTEXT_STALE / VERSION_STALE|CAS thất bại|Tải lại; user quyết định áp draft|
|409 QUOTE_EXPIRED / QUOTE_CHANGED|TTL/rate/room/policy đổi|Tạo quote mới, xác nhận lại|
|409 AVAILABILITY_CHANGED|Thiếu tồn một hoặc nhiều đêm|Không commit một phần; tìm phương án khác|
|409 QUOTE_USED / ACTIVE_BOOKING_EXISTS|Quote đã dùng / stay có booking active|Mở booking hiện hữu theo quyền|
|409 IDEMPOTENCY_CONFLICT|Key cũ, payload mới|Dừng retry; intent mới phải explicit|
|409 STAY_HAS_BOOKING|Xóa stay có bất kỳ booking liên kết|Quản lý tại booking, không xóa|
|409 CANCEL_NOT_ALLOWED|Policy/thời điểm/status không cho phép|Hiện lý do server|
|413 MEDIA_TOO_LARGE|Bytes/pixels/duration vượt cap|Chọn tệp nhỏ/ngắn hơn|
|422 OUT_OF_SCOPE / MEDIA_UNCLEAR / IMAGE_MISMATCH / INTENT_REQUIRED|Gate/domain/intent sai|Hỏi rõ/chọn lại/form, không tool nghiệp vụ|
|429 RATE_LIMITED / BUDGET_EXHAUSTED|Quota/budget hết|retryAfter hoặc dùng core|
|503 PROVIDER_UNAVAILABLE / SERVICE_UNAVAILABLE|Provider/DB/service không sẵn|Giữ nháp; booking chưa rõ phải lookup|

REFUSED/NEEDS_INPUT/DEGRADED là kết quả assistant đã xử lý, có thể nằm trong200/202 polling. Không dùng chúng để báo booking thành công. Server không trả raw provider errors/stack/prompt.

## 7. Socket, device và deep link

Socket xác thực Firebase token khi connect; server gán room UID. `booking.changed {id,version}` và `inbox.changed {id,version}` chỉ là tín hiệu refetch. Không chấp nhận client join UID tùy ý; disconnect hoặc re-auth khi token hết hạn. Reconnect/focus luôn refetch. Một API replica ở bản đầu; worker ghi outbox, API relay đọc event; không giả định worker Socket.IO tự nối được clients của API.

Device binding có installation UUID tạo trong SecureStore, bindingVersion tăng mỗi gắn/đổi user, lease24 giờ refresh khi foreground. Token nhận từ Expo theo projectId; unique token không gắn đồng thời hai user. `detachToken` trả một lần khi bind, chỉ dùng DELETE đúng installation/version, lưu hash server. Đăng xuất online detach trước SDK signout; dù detach lỗi vẫn xóa UI riêng. Offline chỉ lưu pending detach gồm installation/version/token trong SecureStore, retry khi có mạng; nếu đã bind user mới thì stale detach không ảnh hưởng. Không có hứa hủy tức thời trên server khi mất mạng. Push payload dùng thông điệp chung “Có cập nhật cho kỳ lưu trú” và eventId, không ngày ở, tên/email hoặc chi tiết riêng; mở phải login và kiểm owner.

Deep link nội bộ allowlist `ie307://notifications/{uuid}`, `ie307://bookings/{uuid}`, `ie307://stays/{uuid}`; không thực thi URL do AI sinh. Cold start chờ auth hydration rồi GET, xử lý deleted/cancelled/stale. Server current state thắng payload. Mark read chỉ khi notification screen thực sự mở, không khi nhận push/receipt.
