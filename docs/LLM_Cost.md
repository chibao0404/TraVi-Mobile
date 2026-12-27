# Chi phí prompt và cách tiết kiệm token

Đo ngày 27/12/2026 với `deepseek-flash`, 18 câu hỏi (12 tìm phòng, 6 lịch trình), dữ liệu thật của Đà Nẵng, Đà Lạt, TP. Hồ Chí Minh. Token là số DeepSeek trả về trong `usage`, không phải ước lượng. Chạy lại: `apps/api/scripts/measure-prompts.mjs`.

## Đơn giá (USD cho 1 triệu token)

| | Đầu vào đã có trong bộ nhớ đệm | Đầu vào mới | Đầu ra |
|---|---|---|---|
| Giờ cao điểm | 0,006 | 0,30 | 1,20 |
| Giờ thấp điểm | 0,003 | 0,15 | 0,60 |

Nguồn: https://api-docs.deepseek.com/quick_start/pricing/ (đọc ngày 27/12/2026). Cao điểm là 01:00–04:00 và 06:00–10:00 UTC, thứ Hai đến thứ Sáu, tức 08:00–11:00 và 13:00–17:00 giờ Việt Nam.

## Chi phí hiện tại (trung bình mỗi lần gọi)

| Loại | Token vào | Trong đó từ bộ nhớ đệm | Token ra | USD cho 1.000 lần, cao điểm | Thấp điểm |
|---|---|---|---|---|---|
| Đọc câu tìm phòng | 2.618 | 2.112 | 86 | 0,267 | 0,134 |
| Đọc câu lịch trình | 1.739 | 1.280 | 76 | 0,237 | 0,118 |

Một lịch trình gọi thêm một lần để viết lời giới thiệu. Đo một lượt thật ở Nha Trang: 1.393 + 406 token vào, 70 + 108 token ra, khoảng 0,00049 USD ở giờ cao điểm.

## Hiệu quả từng cách, giờ cao điểm

| Cách làm | Không áp dụng (USD/1.000 lần) | Có áp dụng | Giảm |
|---|---|---|---|
| Đặt danh sách cố định lên đầu, câu của khách xuống cuối · tìm phòng | 0,626 | 0,267 | 57% |
| Như trên · lịch trình | 0,387 | 0,237 | 39% |
| Bí danh ngắn (h1, p1) thay mã UUID · tìm phòng | 1,206 | 0,607 | 50% |
| Như trên · lịch trình | 0,548 | 0,392 | 28% |
| Tắt chế độ suy luận · tìm phòng | 0,840 | 0,607 | 28% |
| Như trên · lịch trình | 0,616 | 0,392 | 36% |
| Mô hình chỉ đọc nhu cầu, máy chủ tự tra phòng và giá (so với gửi cả danh mục phòng) · tìm phòng | 4,851 | 0,607 | 87% |

- Ba cách sau được so với bản trước khi đổi thứ tự (0,607 và 0,392), nên không cộng dồn các tỉ lệ.
- Tắt suy luận còn giảm thời gian chờ từ 1.143 xuống 582 ms (tìm phòng).
- Mọi phương án đều đọc đúng các ý kiểm tra: 12/12 câu tìm phòng, 6/6 câu lịch trình (phương án danh mục chỉ thử phần tìm phòng). Bộ câu nhỏ, nên đây là kiểm tra không giảm chất lượng, không phải độ chính xác chung.
- Câu đơn giản được luật từ khóa xử lý, không gọi mô hình: 17/76 lượt trong cơ sở dữ liệu thử nghiệm (22%). Đây là lượt do nhóm tự thử, không phải khách thật.

## Giới hạn

- Mỗi phương án đo một lượt. Tỉ lệ dùng lại bộ nhớ đệm phụ thuộc lượng khách, DeepSeek không cam kết luôn có.
- Sổ `usage_ledger` trước 27/12/2026 ghi số byte, không dùng làm số token. Từ ngày này ghi đúng token thật. Cột tiền vẫn là 0 vì chưa lưu phần bộ nhớ đệm và chưa bật hạn mức chi.
