# IE307 · Checkpoint triển khai

**SL00 · Đang thực hiện.** Repo Phase 4 là [TraVi-Mobile](https://github.com/chibao0404/TraVi-Mobile). Repo trống khi bắt đầu. Dùng đặc tả Implementation v1.0 và [UI Final Phase 3 đã duyệt](https://www.figma.com/design/8K1dUxi6mLrXEN6pxPFbUC?version-id=2434218251336150015&node-id=1-4).

- [Ma trận tương thích và bằng chứng SL00](docs/SL00_Compatibility.md)
- [Backlog](docs/Implementation_Backlog.csv) · [70 UAC và mức kiểm](docs/UAC_Implementation_Matrix.csv)
- [ADR-001](docs/ADR-001_SL00_Toolchain.md) · [OpenAPI](packages/contracts/spec/openapi.json)

Đã kiểm migration Prisma trên PostgreSQL 18.3, tranh chấp row lock, CHECK/partial index, rollback outbox và nhận job pg-boss. NestJS readiness, Firebase Auth Emulator qua Admin SDK, các adapter fixture và TypeScript mobile có bằng chứng chạy.

Android đã prebuild. Lần Gradle đầu ở chế độ offline thiếu Google Services Gradle plugin 4.4.4. Bản iOS chờ máy macOS/Xcode. Quyền dự án và quota/Data Controls của provider live còn mở. F07, Back với 0–3 lựa chọn và Reduce Motion chưa có kiểm runtime ứng dụng.

Giữ các trạng thái UAC implementation là NOT_RUN ở cấp nghiệm thu. Tiếp tục SL01 theo hợp đồng auth/context, rồi theo thứ tự backlog. Giữ inference trả phí ở trạng thái tắt trong fixture profile.
