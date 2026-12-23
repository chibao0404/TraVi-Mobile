# GATE 1 · §84 · Delta A–D

Baseline fd7048a. API fffcd32. Runtime e505c21. Local only, fixture Auth, AUTO_CONFIRM. Thay thế các chỉ dẫn mâu thuẫn §81–83. Không thay đổi ledger UAC hay trạng thái nghiệm thu.

## Finding, nguyên nhân và mapping

- G1-F01 · S01 dùng hai điều kiện cho nội dung và nhãn nên validation giữ trường sau ACK. Dùng expanded chung, mở khi submit lỗi, giữ giá trị khi đóng.
- G1-F02 · sync trước đây kế thừa stayId. S01 từ tab luôn độc lập. Từ S10 chọn chủ đích mới mang nguồn và revision đã xem. Phân tách nháp theo nguồn, reset kết quả và lựa chọn khi đổi phạm vi. S11 chỉnh qua context riêng. S15 dùng cùng nhu cầu trong phạm vi.
- G1-F03 · Lấy liên kết từ context cũ có thể gắn sai dù ngày giống nhau. S02–05 và S12 giữ nguồn. Đổi tiêu chí cho chọn tìm riêng, quay lại hoặc tìm mới để cập nhật qua O06. Chỉ gắn sau xác nhận và ACK. POST quotes độc lập gửi stayId và expectedStayRevision cùng null. Theo kỳ kiểm revision và context, kiểm lại trước consent. UNKNOWN khôi phục trước, không tự replay.
- G1-F04 · Thông báo chung không phân biệt hết tồn với xung đột. Hiển thị lỗi trong nội dung, đối chiếu kỳ mới, tìm riêng hoặc tải lại tùy nguyên nhân. Hết tồn về S02, đổi quote yêu cầu đồng ý lại.
- G1-F05 · Một booking active mỗi kỳ. Sheet chặn nền cho xem booking hiện tại, quay lại hoặc đặt thêm qua nhu cầu mới, không sửa bản ghi trước.
- G1-F06 · Trước đây bỏ từng phòng cần result set mới. S10 mở đúng phòng, xác nhận trước khi bỏ, phương án cuối dùng quy trình riêng O07 nếu được phép. Không xóa kỳ có lịch sử.
- G1-F07 · Quy tắc cũ hiển thị tab ở màn con. Chỉ bốn gốc hiện tab. Xem [Navigation](Navigation.md). Kiểm cả hai loại Back trước khi chuyển tab, S11 dirty guard, S13 về Đã đặt, S14 về danh sách hoặc kỳ nguồn.

## PATCH /stays/{id}

Với resultSetId null, cho phép candidateRoomIds là tập con thực sự không rỗng theo thứ tự cũ, không trùng. Label và criteria không đổi, context thuộc owner, contextRevision và expectedRevision hợp lệ. UI bỏ một ID. Giữ checkedAt và candidatesNeedRefresh, nén position, tăng revision một lần, xử lý watch STAY và outbox cùng transaction. Không thay đổi watch BOOKING, allocation hoặc booking lịch sử. Nhánh no-op, sửa ngày/ngân sách giữ IDs và thay thế có result set vẫn riêng. Không migration.

## Checklist retest

R01 lưu nháp hai lần, thu gọn và thử thiếu ngày. R02 từ S11 về gốc, tìm độc lập. R03 phương án thứ hai, Back, đổi tiêu chí, kiểm O06. R04 đặt thêm, kiểm hai mã. R05 bỏ 3→2→1, thử lịch sử. R06 offline, expiry, sold out. R07 Back về gốc rồi mới chuyển tab, đổi UID và kiểm chữ lớn. Owner ghi kết quả riêng. Chưa đóng G1-Q01–08.
