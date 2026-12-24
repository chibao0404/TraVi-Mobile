# Gate 2 · Mốc bàn giao ngày 25/12/2026

**SL06 đang dở · Gate 2 mở · Chưa nghiệm thu cuối.** Đây là điểm tiếp tục công việc trên nhánh `feat/sl06-gate2-completion`. Chưa mở PR hoặc merge. Chưa bắt đầu SL07.

[Chạy demo](Getting-Started.md) · [Lịch sử dự án](../CHECKPOINT.md) · [Hướng dẫn đóng góp](../CONTRIBUTING.md)

## Mốc Git

| Thành phần | Giá trị |
| --- | --- |
| Main dùng làm gốc | `365a1e2288b5e498290f5e9b9b76839e5ff49726` |
| Commit local của Work | `c63f1a96839ce8defec8210caee3ca249b265d07` |
| [Snapshot source trên GitHub](https://github.com/chibao0404/TraVi-Mobile/commit/680939a2fee16c028f3aaf2bf27ed8569a3c46e7) | `680939a2fee16c028f3aaf2bf27ed8569a3c46e7` |
| Git tree chung của hai bản source | `be48544d379184ea503039d2d732d68072da86d4` |

Snapshot được dựng từ patch đầy đủ 74 tệp trên main, giữ nguyên nội dung nhưng không mang theo chuỗi commit local. Commit tài liệu đi sau chỉ cập nhật README, checkpoint và hướng dẫn. Giữ worktree cũ để tra lịch sử. Nếu đang dùng nhánh local cũ, hãy tạo checkout mới từ remote khi làm tiếp. Không force-push hoặc pull ghép hai lịch sử.

## Có gì trên nhánh này?

SL01–05 đã tích hợp trước mốc này. Gate 1 được chấp nhận trong phạm vi Android core với tồn đọng đã ghi. SL06 thêm chat, chính sách, kiểm tra đầu ra, xác nhận và hạ tầng media. Phiên bàn giao chạy offline bằng fixture. Không suy rộng kết quả sang provider thật, thiết bị iOS hay build phát hành.

**Lỗi cần xử lý trước tiên — E06.01 trên đường mặc định.** Từ nhu cầu Đà Lạt 28–30/12/2026, 2 khách, 2 triệu đồng toàn kỳ, chưa có ưu tiên, revision 1, gửi ở S15:

> Ưu tiên phòng có bàn làm việc, ngân sách khoảng một triệu rưỡi mỗi đêm.

- Mặc định `text-planner-v1` hỏi xác nhận ngân sách toàn kỳ và thiếu đề xuất ưu tiên bàn làm việc. Không thay đổi dữ liệu. Đây là lỗi đã tái hiện trên Android với fixture.
- Trong harness riêng, `action_v1` với provider mock cho đề xuất đúng 1.500.000 ₫/đêm × 2 = 3.000.000 ₫ toàn kỳ, DESK là ưu tiên. ACK một lần tăng revision lên 2. Kết quả mock không thay cho nghiệm thu Android Live.
- Nhu cầu độc lập N có cùng metadata cho tìm phòng và hỏi thời tiết. Cờ theo scope đơn thuần không đủ để chọn Planner. Chuyển toàn bộ N sang Action làm mất sort, ngày, tiêu chí bắt buộc, chính sách, thời tiết và nghiệp vụ báo giá. Không định tuyến bằng câu mẫu, không gọi Planner lần hai sau lỗi.

## Kết quả Work ở mốc source

Theo ma trận Gate2.csv trong gói bàn giao c63f1a9, 7 tiêu chí đạt trong phạm vi kiểm thử, 11 đạt một phần, 1 lỗi. Đây là kết quả từng tiêu chí, không phải tỷ lệ sẵn sàng phát hành.

| Trạng thái | Tiêu chí |
| --- | --- |
| PASS theo bằng chứng offline | E05.01–02, E06.08–11, E06.13 |
| PARTIAL | E05.03–06, E06.02–07, E06.12 |
| FAIL | E06.01 trên đường mặc định |

## Tiếp tục từ đây

1. Chốt một phương án routing bảo toàn sáu công cụ trên N, X và Y. Kiểm tra đầu tiên bằng hai câu cùng metadata “Tìm phòng phù hợp ngân sách” và “Thời tiết kỳ này”, sau đó POC03, sort, chi tiết, chính sách và yêu cầu đặt. Quyền truy cập và quyết định ghi thuộc backend và luồng xác nhận UI.
2. Kiểm thêm các ca PARTIAL, nhất là weather trả muộn, Browse và chat khác tập kết quả, đổi UID, guest quay về S12, S11/O11 ghi đồng thời, hủy và mở lại app. Đối chiếu quyền và tải AI (E2).
3. Khi đã thống nhất tuyến sản phẩm, xác minh lại quyền riêng trước khi thử Live. Kết quả trước đó gồm Owner POC03 FAIL trên 3c3e14a và Work OUTPUT trên a2151e0, chưa rõ nguyên nhân chi tiết. Tại mốc bàn giao còn 1 lượt Owner chưa dùng, chưa cấp thêm lượt Work. Chưa có permit hoạt động. Không tái dùng quyền cũ hoặc bật provider khi cài máy mới.
4. Review toàn bộ thay đổi, kiểm tra main, regression, ngân sách CI và quyền tích hợp trước PR. Chỉ đóng Gate 2 sau nghiệm thu có bằng chứng. Sau đó cập nhật Implementation v1.2 và phân công Gate 3.
