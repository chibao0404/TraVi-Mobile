# IE307 · SL00 · GATE 0

**Trạng thái hiện hành · Có bằng chứng để review, GATE 0 còn mở.** Nhánh local main dành cho bản khởi tạo và kiểm tương thích. Chờ duyệt SL00 trước khi bắt đầu các slice sản phẩm. Nhánh SL01 thử nghiệm và đầu ra build cũ đã được thu hồi khỏi workspace hoạt động. SL01 giữ NOT_STARTED trong backlog.

- [Checklist đối chiếu đặc tả, ma trận và bằng chứng SL00](docs/SL00_Compatibility.md)
- [Manifest toolchain](docs/Release_Manifest.json) · [ADR toolchain](docs/ADR-001_SL00_Toolchain.md)
- [Backlog 11 slice](docs/Implementation_Backlog.csv) · [Bảng 70 UAC](docs/UAC_Implementation_Matrix.csv)
- [OpenAPI](packages/contracts/spec/openapi.json) · [UI Final Phase 3](https://www.figma.com/design/8K1dUxi6mLrXEN6pxPFbUC?version-id=2434218251336150015&node-id=1-4)

Trên máy Windows đã chứng minh PostgreSQL 18.3, Prisma migration lặp, CHECK/partial indexes, row lock, rollback outbox, worker pg-boss, Nest health và Firebase Admin bằng Auth Emulator. Các adapter Groq và lưu trữ được kiểm bằng fixture. Android development APK x86_64 đã build thành công từ thư mục ngắn sau lỗi Reanimated/Ninja ở OneDrive. Đã cài APK lên Android Emulator API 36 và mở được Dev Launcher. Các probe Firebase, ảnh, micro, thông báo và TTS còn chờ vì chưa mở được Metro trong phiên kiểm này. iOS đã kiểm cấu hình Expo, plist fixture và xuất được bundle JavaScript.

Dev build iOS cần máy hoặc runner macOS có Xcode. Dự án Firebase thật, quota/entitlement và Data Controls của nhà cung cấp inference, push thiết bị thật và cấu hình R2 thật vẫn cần kiểm chứng theo môi trường. Chi phí, hạ tầng và quyền truy cập cần có thông tin của dự án trước khi bật chế độ live.

Hiện chỉ có màn chẩn đoán SL00. Giữ 70 UAC và trạng thái giao diện ở mức chưa nghiệm thu runtime.
