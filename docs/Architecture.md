# Cấu trúc mã nguồn

[Chạy dự án](Getting-Started.md) · [Mục lục tài liệu](README.md)

Tài liệu này cho biết mỗi phần nằm ở đâu và tầng nào được gọi tầng nào. Khi thêm tính năng, tìm thư mục tính năng tương ứng trước, chỉ tạo thư mục mới khi đó là tính năng mới.

```text
apps/
  api/          NestJS: HTTP, nghiệp vụ, truy cập PostgreSQL
  worker/       Tác vụ nền của đơn đặt phòng
  mobile/       Ứng dụng Expo / React Native
packages/       Hợp đồng API, token thiết kế, dữ liệu mẫu
infra/prisma/   Schema và migration (migration đã áp dụng thì không sửa)
```

## Backend · `apps/api`

```text
src/
  main.ts, app.module.ts
  core/              Kết nối DB, transaction, lỗi HTTP, tiền tệ
  modules/<tính năng>/
    *.module.ts      Khai báo phụ thuộc
    *.controller.ts  Nhận và trả HTTP
    *.service.ts     Nghiệp vụ và transaction
    *.rules.ts, *.view.ts, *.queries.ts …   Quy tắc, dạng trả về, truy vấn riêng
  modules/assistant/
    intent/          Đọc ý định trong câu nhắn
    model/           Cổng gọi LLM và giới hạn sử dụng
    chat/            Gợi ý phòng và lịch trình
    action/          Đọc yêu cầu thay đổi nhu cầu
    workflow/        Các bước xử lý một lượt chat
  seed/              Tạo dữ liệu demo
  evaluation/, spikes/   Đánh giá AI và thử nghiệm cũ, không nằm trong app chính
test/<tính năng>/    Test theo tính năng
scripts/             Lệnh seed và cập nhật giá
```

- Controller không chứa nghiệp vụ. Service không biết gì về HTTP ngoài mã lỗi chung.
- Giá, tồn phòng và mọi thay đổi dữ liệu do service quyết định, không lấy từ app hay LLM.

## Mobile · `apps/mobile`

```text
app/                 Đường dẫn màn hình (Expo Router), chỉ gọi shell
src/
  shell/             Khung app: tab, điều hướng, cổng đăng nhập
  features/<tính năng>/
    <Màn hình>.tsx   Ghép các component
    use*.ts          Trạng thái và thao tác của màn hình
    components/      Phần hiển thị
  shared/            Thành phần dùng ở nhiều tính năng
  data/              Redux store và các lệnh gọi API
  core/              Phiên đăng nhập, địa chỉ máy chủ, chuỗi tiếng Việt
  domain/            Kiểu dữ liệu và quy tắc thuần, không phụ thuộc React
  diagnostics/       Màn hình kiểm tra thiết bị
test/                Toàn bộ test
```

Chiều phụ thuộc đi một hướng, không import vòng:

```text
shell → features → shared → data → core → domain
```

Trợ lý có năm hook, ghép lại trong `features/assistant/hooks/useAssistant.ts`:

| Hook | Nhiệm vụ |
| --- | --- |
| `useChatState` | Trạng thái chung và kiểm tra trả lời còn hợp lệ |
| `useChatHistory` | Tải tin cũ, tìm lại yêu cầu chưa rõ kết quả |
| `useChatTurns` | Gửi câu hỏi, chờ trả lời, áp dụng đề xuất |
| `useClarification` | Hỏi thêm ngày, số khách, ngân sách |
| `useChatSources` | Đổi giữa nhu cầu đang tìm, kỳ đã lưu và đơn đặt |

Các tài liệu SL02–SL06 và file evidence ghi lại tình trạng lúc bàn giao từng đợt, nên vẫn dùng đường dẫn cũ.
