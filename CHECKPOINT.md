# IE307 · SL00 · GATE 0

**GATE 0 OPEN · Firebase Cloud smoke đã chạy · SL01 NOT_STARTED.** Nhánh local main chỉ triển khai khởi tạo và kiểm tương thích SL00. Chủ dự án xác nhận GATE 0 sau khi hoàn tất các điều kiện nghiệm thu.

- [SL00 compatibility và kết quả Firebase theo từng ca](docs/SL00_Compatibility.md#firebase-cloud-integration-spike--kết-quả-hiện-hành)
- [Manifest toolchain và Android build](docs/Release_Manifest.json) · [ADR toolchain](docs/ADR-001_SL00_Toolchain.md)
- [Backlog 11 slice](docs/Implementation_Backlog.csv) · [Bảng 70 UAC](docs/UAC_Implementation_Matrix.csv)
- [OpenAPI](packages/contracts/spec/openapi.json) · [UI Final Phase 3](https://www.figma.com/design/8K1dUxi6mLrXEN6pxPFbUC?version-id=2434218251336150015&node-id=1-4)

## Firebase Cloud Integration Spike

| Lớp | Kết quả |
| --- | --- |
| Cấu hình | PASS. Android, iOS và ADC cùng project `travi-mobile-24db8`. Android package và iOS bundle ID giữ `com.travi.ie307`. Ignore rules đã thử và không có file tương ứng được Git theo dõi. |
| Firebase Cloud REST → Admin SDK | PASS 15/15 ở lượt đầy đủ `--with-loopback`. Cả Anonymous và Email/Password đã cấp token. Admin từ chối token sai project, sửa chữ ký và sai định dạng. Refresh và sign-out local qua. Verifier loopback nhận token hợp lệ và từ chối token lỗi. Hai tài khoản test của lượt chạy đầy đủ được Admin xóa. |
| Firebase Auth Emulator | PASS 1/1. Cả Anonymous và Email/Password qua regression. Chế độ Cloud từ chối cấu hình emulator. |
| Android Cloud | PASS build và chữ ký APK x86_64. AVD BLOCKED do thiếu dung lượng ổ C. Cài APK và Firebase native NOT_RUN. Khởi động Metro BLOCKED bởi policy. |
| iOS Cloud | PASS cấu hình Expo, plist và EAS. Build native BLOCKED vì chưa có macOS/Xcode khả dụng. Firebase native NOT_RUN. |

Mã APK Cloud `026115f`, ca loopback `9035bea`. Các kết quả còn chờ và lệnh chạy lại ở [báo cáo SL00](docs/SL00_Compatibility.md). Khóa ADC nằm ngoài repo. Quyền tra cứu và xóa tài khoản test đã được chứng minh bằng thao tác thật.

## Tiếp tục GATE 0

1. Giải phóng dung lượng ổ C, khởi động AVD và cài APK Cloud. Chạy hai probe bằng Metro trên máy anh rồi ghi kết quả backend verify và dọn tài khoản. Công cụ trong phiên này bị policy chặn mở Metro.
2. Dùng môi trường macOS/Xcode đã có quyền để dựng iOS Development Client và chạy probe native.
3. Hoàn tất các điều kiện SL00 khác còn chờ trong checklist. PostgreSQL, Prisma, pg-boss, Nest health và Firebase Auth Emulator đã có bằng chứng local. Groq và lưu trữ đã có bằng chứng fixture. Native picker, micro, TTS, thông báo, push thật, R2 thật, entitlement và Data Controls còn chờ theo checklist.

Giữ 70 UAC và 179 trạng thái UI ở mức chưa nghiệm thu implementation/runtime. Chủ dự án duyệt GATE 0 trước SL01.
