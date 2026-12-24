# TraVi Mobile

**Tìm phòng, so sánh tổng tiền cho cả kỳ và kiểm tra điều kiện hủy trước khi đặt.** TraVi cũng lưu các phương án lưu trú để người dùng xem lại lịch trình và dự báo thời tiết theo ngày.

[Chạy trên Android](docs/Getting-Started.md) · [Checkpoint Gate 2](docs/Gate2-Checkpoint.md) · [Thiết kế Figma](https://www.figma.com/design/8K1dUxi6mLrXEN6pxPFbUC?version-id=2434218251336150015&node-id=1-4) · [Đóng góp](CONTRIBUTING.md)

> [!IMPORTANT]
> **Bản bàn giao đang phát triển** trên `feat/sl06-gate2-completion`. Gate 2 còn mở. Hãy dùng dữ liệu mẫu và Auth Emulator. AI Live và Weather Live đều tắt. Đường chat mặc định chưa xử lý đúng yêu cầu thay đổi ngân sách theo đêm kèm ưu tiên bàn làm việc.

| Tìm phòng | Chi tiết phòng | So sánh |
|:---:|:---:|:---:|
| <img src="docs/evidence/sl02-polish/S01.png" width="215" alt="Danh sách kết quả tìm phòng"> | <img src="docs/evidence/sl02-polish/S03.png" width="215" alt="Thông tin phòng"> | <img src="docs/evidence/sl02-polish/compare.png" width="215" alt="Các lựa chọn đặt cạnh nhau"> |

*Ảnh Android từ vòng kiểm thử SL02. Giao diện ở nhánh hiện tại có thể khác.*

## Bắt đầu

Repo riêng tư của đồ án IE307. Bạn cần quyền đọc repo. Trên Windows, mở PowerShell 7 trong một thư mục có đường dẫn ngắn. Chuẩn bị Git, Node.js 24.18.x và pnpm 11.25.0.

```powershell
git clone --branch feat/sl06-gate2-completion https://github.com/chibao0404/TraVi-Mobile.git travi
cd travi
pnpm.cmd install --frozen-lockfile --strict-peer-dependencies
```

**Lần đầu chạy?** Làm tiếp [bước 2 trong hướng dẫn Android](docs/Getting-Started.md#2-kiem-tra-ban-build). Hướng dẫn bao gồm Prisma, PostgreSQL, Firebase Auth Emulator, worker, Metro, APK và cách kiểm tra trên máy ảo. Không cần tài khoản dịch vụ AI. Ứng dụng dùng module Firebase native nên cần development build của Expo.

## Có thể thử gì?

| Phạm vi | Trạng thái |
| --- | --- |
| Tài khoản và nhu cầu | SL01–04 đã tích hợp. Dùng phiên khách, chọn ngày, số khách và ngân sách toàn kỳ. Tìm, so sánh, lưu kỳ ở và thử quy trình báo giá, đặt, hủy trên dữ liệu mẫu. |
| Thời tiết | SL05 đã tích hợp. Kiểm tra ngày có dữ liệu, ngày còn thiếu, nguồn và thời điểm cập nhật. Một số tình huống đồng bộ với chat còn chờ nghiệm thu. |
| Trợ lý | SL06 đang thực hiện. Có bằng chứng tìm và so sánh ở các lần kiểm thử trước. Cần hoàn thiện định tuyến và xác nhận thay đổi tiêu chí trên đường chạy mặc định. |
| Tiếp theo | SL07 giọng nói, SL08 hình ảnh, SL09 theo dõi và thông báo, SL10 kiểm chứng bản phát hành. |

## Dữ liệu đi qua đâu?

```mermaid
flowchart TD
  Mobile["Expo · React Native"] -->|Đăng nhập| Auth["Firebase Auth Emulator"]
  Mobile -->|HTTP và ID token| API["NestJS API"]
  API -->|Kiểm tra quyền và nghiệp vụ| DB[("PostgreSQL · Prisma")]
  API --> Assistant["Trợ lý và bộ kiểm tra đề xuất"]
  Assistant -->|Yêu cầu đã kiểm tra| Tools["Tìm phòng · báo giá · thời tiết"]
  Tools --> DB
  DB -->|Outbox| Worker["Worker xử lý đặt phòng"]
```

API kiểm tra quyền, giá và tồn phòng. Kết quả tìm kiếm không giữ chỗ. Trợ lý có thể đề xuất, còn người dùng xác nhận đặt phòng trên giao diện. Khi chat gặp lỗi, bạn vẫn dùng được biểu mẫu tìm phòng.

| Thư mục | Nội dung |
| --- | --- |
| [apps/mobile](apps/mobile) | Expo Router, màn hình và trạng thái phía thiết bị |
| [apps/api](apps/api) | NestJS, xác thực, nghiệp vụ lưu trú và trợ lý |
| [apps/worker](apps/worker) | Tác vụ nền và xử lý kết quả đặt phòng |
| [packages/contracts](packages/contracts) | OpenAPI, schema và ví dụ |
| [packages](packages) · [infra](infra) | Domain, design tokens, fixtures và hạ tầng local |

## Kiểm tra và đóng góp

Sau khi cài đặt và sinh Prisma Client, chạy tại thư mục gốc.

```powershell
pnpm.cmd build
pnpm.cmd check:mobile
pnpm.cmd test:adapters
node scripts/sl00-ci/no-live.mjs
node scripts/sl00-ci/contracts.mjs
```

Đọc [hướng dẫn vận hành](docs/Local_Runbook.md) cho các bài kiểm thử sâu hơn. Đối chiếu [checkpoint mới nhất](docs/Gate2-Checkpoint.md) trước khi dùng tài liệu lịch sử trong [docs](docs/README.md). Tạo nhánh riêng khi phát triển, xem [CONTRIBUTING.md](CONTRIBUTING.md) trước khi gửi thay đổi.

Không commit thông tin đăng nhập, khóa nhà cung cấp, dữ liệu cá nhân hoặc cấu hình Firebase thật. Thiết kế Figma có quyền truy cập riêng. Kiểm tra quyền sử dụng tài sản trước khi công bố.
