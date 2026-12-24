# SL06 · Truy vết S15 sau Android AI Live Demo

Baseline `238d19fc03ff35395ca5c55f5449e6a7af4a1cee`. GATE 2 OPEN. Chỉ sửa bộ xử lý API và hướng dẫn Planner của demo. Không thay schema, mobile, quyền, ngân sách hay cơ chế admission.

## Bằng chứng từ phiên cũ

Đối chiếu thứ tự, thời gian, trạng thái và request hash giữa lịch sử S15 trong PostgreSQL fixture và diagnostics demo. Đánh số lượt từ 0. Cùng context N, revision 1, Đà Lạt 28–30/12/2026, hai khách, 3.000.000 ₫ toàn kỳ, chưa có ưu tiên. Cả năm request đều không gắn resultSetId. S15 gửi parentTurnId riêng với danh sách duyệt phòng. Backend kiểm tra lượt cha gần nhất trong 5 phút. Planner demo nhận tiêu chí hiện tại, không nhận nội dung lịch sử, slots cha hay mã phòng riêng tư.

| Lượt | UTC 24/12 | Cha | Câu | Planner HTTP 200 | Token tổng | Byte JSON sau chuẩn hóa |
|---|---|---|---|---|---:|---:|
| 2 | 02:23:27 | 1, quá 5 phút | 1 | SEARCH | 848 | 278 |
| 3 | 02:24:14 | 2 | 2 | SEARCH | 929 | 335 |
| 5 | 02:26:40 | 4 | 1 | SEARCH | 841 | 278 |
| 6 | 02:27:39 | 5 | 2 | SEARCH | 854 | 321 |
| 7 | 02:28:44 | 6 | 3 | COMPARE | 688 | 103 |

Cả năm lượt qua kiểm tra schema và dừng tại NEEDS_INPUT, không có truy xuất phòng, thẻ, evidence, action hoặc Composer. Hai lượt tìm thành công 1 và 4 có ba thẻ mỗi lượt. Lượt 4 cách lượt 7 khoảng 201 giây. Phiên cũ tự dừng CAP 10/10, STOP=True. Không lấy lại quyền hoặc dùng lại credential.

## Nguyên nhân và phạm vi chắc chắn

1. Hai lượt tìm theo giá đang chọn nhận “Bạn kiểm tra lại tiêu chí, ngày và ngân sách trước khi tiếp tục nhé.” Nguồn là ambiguous() trong authorize của assistant-intent.ts. Không mất tiêu chí khi lượt cha cũ hết hạn. Replay trước sửa cho thấy GUESTS dạng “hai đứa mình” bị từ chối, số khách trùng có thể tạo bước xác nhận thừa, “ngân sách hiện tại” bị đòi số tiền mới. Với SEARCH rỗng, chắc chắn và không có trường sai, riêng câu đầu có thể qua bản cũ. Không suy diễn Planner luôn sai. Bản sửa đối chiếu số khách trùng và ngữ cảnh, hỏi trường thiếu, giữ bước xác nhận cho thay đổi.
2. Hai lượt ưu tiên bàn làm việc nhận đúng thông báo chung như câu 1. Bản cũ parseMoney yêu cầu chữ số, không đọc được “một triệu rưỡi”. Khi đã chuyển sang số, selection.prefer vẫn chặn kết hợp với slots.amount. REFINE độc lập trước đây chỉ nhận ngân sách. Sửa bằng kiểm tra nguyên văn, xác thực số tiền và đơn vị riêng rồi ghép desk vào preferences của luồng xác nhận sẵn có. Không tự ghi. Hai đêm × 1.500.000 ₫ = 3.000.000 ₫. PATCH sai tổng bị HTTP 400, xác nhận đúng đưa revision 1 lên 2 do thêm desk, tìm tiếp sau ACK.
3. “Hiện mình chỉ hỗ trợ Đà Lạt. Bạn muốn tìm ở Đà Lạt không?” xuất phát từ veto sau khi canonical bỏ dấu làm trùng “hai phòng” và “Hải Phòng”. COMPARE đã được nhận. 103 byte khớp intent-v3 COMPARE rỗng với target và secondary null, uncertain false. Veto chạy trước xử lý fields. Sau sửa, phân biệt số lượng trước khi bỏ dấu. Backend kiểm tra các thẻ đã hiển thị, owner, context, revision, hạn, thành viên tập kết quả và dữ liệu hiện hành. Ba phòng thì hỏi rõ cặp, hai phòng hợp lệ thì so sánh theo đúng ID. Không lấy mặc định hai kết quả đầu cho tham chiếu mơ hồ.

UNKNOWN đối với raw fields và uncertain gốc của câu 1–2. Chỉ lưu intent, độ dài và usage. Không thể quy lỗi riêng cho model hay xác định chính xác nhánh con nào dừng từng lượt. Hướng dẫn demo cũ nói NO_ACTION cho phủ định chung và không tách rõ đơn vị với số tiền. Đã làm rõ hành động còn được yêu cầu, tiêu chí hiện tại, ưu tiên, số phòng và đơn vị. Không kết luận thay prompt đã cải thiện Groq trước khi chạy Live có phép.

## Xác minh offline

- Bộ 22 ca sl06.owner.test.mjs trên ba module cũ được biên dịch riêng từ Git, dùng phụ thuộc không đổi. 2 qua, 20 lỗi. Bản sửa 22/22 qua.
- PASS_FRESH 123/123 Node gồm 22 ca trên cùng demo, admission, calibration mock, policy và slots. API tsc build và --noEmit qua.
- PASS_FRESH 28/28 gồm suite cha, API loopback, PostgreSQL mới, danh tính và Planner/Composer mock. Bảy ca mới gồm đúng hai, ba sau hai lượt xen giữa, hết hạn, sai cha, chọn theo tên, thiếu thành viên và xác nhận kết hợp. Không có booking hoặc quote phát sinh trong ca so sánh.
- NOT_RUN Android và Groq mới. Không phát sinh request hoặc chi phí. Không chạy full regression.

## Retest khi có quyền Live riêng

Dùng fixture tương đương. Hỏi lại theo giá hiện tại, kiểm tra tìm ngay khi đủ dữ kiện. Đề nghị bàn làm việc kèm giá mỗi đêm, kiểm tra tổng và ưu tiên trước khi xác nhận. Sau xác nhận kiểm tra tìm tiếp. Yêu cầu chỉ so sánh khi vừa thấy ba thẻ, chờ hỏi rõ rồi nêu tên hai phòng. Với danh sách chỉ có hai thẻ, kiểm tra đúng cặp và không khởi tạo đặt phòng. Kiểm tra riêng truy vấn địa điểm Hải Phòng vẫn bị chặn.
