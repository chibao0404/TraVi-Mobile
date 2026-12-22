# SL04 · Project Lead Correction F01–F04

WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN · E04.01–08 PARTIAL · SL05 NOT_STARTED

Base 59d0bc91236092178d92b90b434a6fcb34c7bafa. Worktree tv04, feat/sl04-quote-booking. §77 của checkpoint Owner, Implementation Final v1.1 và delta §70–71. Mobile runtime 0e76e9f30a722e30b45e3929bf4584b26e58f2b9. Sau đó chỉ thay kiểm thử và tài liệu. Runtime server và worker giữ nguyên từ base. Xem receipt ngoài Git để đối chiếu SHA, tree, patch và ảnh.

## Findings và bằng chứng

**F01 · E04.04**. FAIL cả CREATE_BOOKING và CANCEL_BOOKING trên base. Sau khi POST mất phản hồi, lookup gặp 401 hai lần làm mất bản ghi booking theo UID. Trước khi sửa, đăng nhập lại cùng UID trả về null. Không có bằng chứng tạo trùng thực tế từ lỗi này.

Session.purge vẫn xóa cache, draft, recovery stay và trạng thái phiên. Khi mất xác thực tạm thời, chỉ giữ journal giao dịch tối thiểu trong SecureStore cùng dấu chủ sở hữu hiện có. Không ghi token, email hay ảnh vào journal. Journal kiểm tra UID đã xác thực REGISTERED qua /me, UID của SDK và generation trước và sau đọc. Khôi phục sau đăng nhập đúng UID, không tự gửi. Logout hoặc bind UID khác xóa dữ liệu cũ. PASS hai thao tác, từ chối đọc trước xác thực, đổi UID, ACK cũ về muộn, 404 và replay đúng payload. Chưa mô phỏng 401 thật trên thiết bị.

**F02 · E04.01–04,07**. S12 hết hạn hoặc giá thay đổi cho lấy báo giá mới. Hàm selectedPage dùng chung với SL03 tải lại kết quả theo revision và kiểm phòng qua các trang. Kiểm context, stay và tình trạng giao dịch trước khi xin quote. Mã báo giá cũ chỉ phục vụ đọc đối chiếu theo chủ sở hữu. So sánh tổng, từng đêm và chính sách. Consent gắn với ID mới. Hết tồn đưa người dùng về tìm phòng với draft còn nguyên. Lỗi kết nối và context cũ có phản hồi riêng. Không tự gửi lại booking.

**F03 · E04.05–06**. Tách Tải lại của Đã lưu và Đã đặt. BookingCard nhóm trạng thái chữ, mã, ảnh, tổng và CTA. Metadata phòng thiếu sẽ tải lại sau lần GET thành công kế tiếp. S14 từ chối có lối tìm phòng khác. Booking đã xác nhận qua ngày trả có nhãn kết thúc suy ra theo ngày Việt Nam của fixture, giữ nguyên trạng thái server. Không thêm thao tác thời tiết.

**F04 · E04.02–08**. Dùng PostgreSQL tạm và hai pool độc lập. DB04 xác định PID đang chờ lock inventory do chính phiên kiểm thử giữ qua pg_blocking_pids. Xác minh trước hạn và sau hạn cùng PID vẫn chờ. Khi nhả khóa không có booking hay tồn bị giữ. Thử mất ACK bằng cách hủy đọc HTTP response thành công tại Port trước khi Session nhận. Kiểm lookup và replay cùng key, một booking, hai đêm RELEASED và version 2. Đây là lỗi có kiểm soát ở client test. Không cắt kết nối khách sạn thật. Chạy pg-boss AUTO_REJECT và MANUAL_TIMEOUT, đợi job hoàn thành, chỉ đưa pending deadline của fixture thử nghiệm về quá khứ rồi enqueue booking.expire. Không thay TTL production hay DB demo. Kiểm linked stay, watch, rollback, hủy, đối soát tồn. Polling kiểm riêng bằng timer thật không phát socket, reconnect và booking.changed bằng callback mock. S04 và S05 có test giữ phòng qua auth, mock hàm cấp quote ở ranh giới route.

## Test

- FAIL trước sửa trên base gồm 2 test auth và 5 test UI chạy với test mới trên source cũ. Xem red-auth và red-ui. Test list mount trực tiếp Transactions để kiểm nút refetch đúng lớp. Trên base nút ở Stays gọi tải kỳ.
- PASS mới gồm Node 34, Jest 59, typecheck mobile, build API và worker, SL04 PostgreSQL 14 theo runner gồm 13 ca con và suite cha, smoke 3 và regression context/catalog 15. Hai test T07 ban đầu thiếu port.load sau khi identify kiểm UID. Đã bổ sung hàm đọc kho trống cho hai mock và giữ nguyên assertion. Không đếm smoke lặp. Bộ green-ui chọn lại một số test, không cộng trùng. Contract, no-live và secret audit trong receipt.
- INHERITED gồm APK debug, ảnh catalog, token thiết kế và ảnh tham chiếu của vòng trước. Không cài lại dependency. Có cảnh báo Node module, pg deprecation và Expo manifest khi chạy offline.
- NOT_RUN gồm iOS runtime (E1 BLOCKED), TalkBack, cắt ACK và auth expiry trên máy thật, native worker reject và timeout, hai AVD tranh tồn và đo socket trên đường truyền thật. Không có ảnh D01 gốc, canvas Figma vẫn chưa được đối chiếu trực tiếp. Không nâng toàn bộ UAC thành PASS.

## Impeccable manual

Critique §71 và ảnh vòng trước cho thấy trạng thái booking và CTA cách rời thẻ phòng, còn nút quay lại khi hết hạn chưa nói rõ bước tiếp theo. Giữ StackHeader, SavedRoomItem, Action, ConfirmDialog và token màu. Dùng chữ trạng thái cùng màu semantic, một CTA chính và không chèn khoảng bù DEV. Kiểm phần tổng, đồng hồ, vùng cuộn, safe area và thao tác khi tăng cỡ chữ. Xem ảnh Android kèm gói.

## Owner retest

1. Chọn kỳ mẫu Đà Lạt. Từ S04 hoặc S05 chọn Phòng Gỗ. Nếu là khách hãy dùng tài khoản giả mới trong Auth Emulator. Xác minh đúng phòng khi trở lại, chưa có booking.
2. Tick đồng ý, chờ hết 5 phút. Chọn Lấy báo giá mới. So sánh cũ và mới, checkbox phải bỏ tick. Chỉ sau khi đồng ý lại mới được đặt. Không cần thay đồng hồ hệ thống.
3. Đặt một lần, theo dõi Chờ xác nhận → Đã xác nhận. Mở Kỳ lưu trú → Đã đặt. Bấm Tải lại, chỉ một thẻ cho mỗi mã. Xem chi tiết, thử Giữ đặt phòng rồi xác nhận hủy. Kiểm thẻ Đã hủy.
4. Thử lại từ kỳ đã lưu, kiểm liên kết S10. Nếu gặp kết quả chưa rõ, xác thực lại đúng UID, mở Kiểm tra yêu cầu trước khi cân nhắc gửi lại. Logout chủ động sẽ xóa journal.
5. Demo AUTO_CONFIRM. Xem [runbook SL04](SL04.md) cho hai fixture khác khi cần phiên mới. Mỗi phiên API có DB riêng. Không khởi động chồng hoặc đổi dữ liệu phiên hiện tại.

## Android · lượt correction

PASS quan sát trên AVD fixture. Từ S05 chọn Phòng Gỗ, đi qua đăng ký và nhận báo giá đúng phòng, kỳ 27–29/12/2026. Chờ đủ hạn tự nhiên sau khi tick. Ảnh lastMinute và expired cho thấy đồng hồ dưới một phút và nút khóa lúc hết hạn. Ảnh renew và fresh ghi giá cũ và mới đều 1.800.000 ₫ cùng hai đêm, chính sách không đổi, consent mới chưa chọn. Không thay dữ liệu seed để giả lập tăng giá. Mã 04250DCC chuyển từ chờ sang xác nhận, sau O08 trở thành đã hủy. S09 trước và sau Tải lại giữ đúng một thẻ. Phòng Sáng kiểm tra cỡ chữ 200% ở S12, đã khôi phục 100%. Overlay Tools của fixture còn hiện ở một số ảnh. Đã mở lại S04 Phòng Gỗ cho Owner. Nếu kết quả tìm kiếm hết hạn, dùng Tìm lại.

PARTIAL cho toàn bộ hành trình. Trên AVD chưa ép tăng giá, hết tồn, mất metadata rồi reconnect, kết thúc kỳ hoặc liên kết kỳ thật. Các ca thay đổi, hết tồn và reconnect dùng kiểm thử tự động. Nhãn sau checkout và lối tìm phòng khác từ S14 REJECTED đã kiểm source, chưa xác minh runtime. Không tự duyệt hoặc đóng gate.
