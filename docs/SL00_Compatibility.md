# SL00 · Ma trận tương thích

| Lớp | Phiên bản hoặc cấu hình | Kết quả | Bằng chứng |
| --- | --- | --- | --- |
| Workspace | Windows, Node 24.18.0, pnpm 11.25.0, TypeScript 5.9.3 | Đã cài frozen strict peer dependencies sau khi khớp React/React DOM và chặn Firebase Web config postinstall | pnpm-lock.yaml, pnpm-workspace.yaml |
| Mobile | Expo 57.0.34, React Native 0.86.3, React 19.2.3, React Native Firebase 24.1.1 | Typecheck và Android prebuild đã chạy. Gradle offline thiếu google-services 4.4.4. Lượt online trong OneDrive qua được plugin, sau đó hết dung lượng khi emulator đang chạy hoặc gặp Ninja build.ninja still dirty. Đang kiểm đường dẫn ngắn chưa có APK chạy. | apps/mobile |
| iOS | Cùng lockfile | Cấu hình Expo introspect, plist demo và static linkage đã kiểm cấu trúc. Chưa build vì Windows thiếu Xcode. | — |
| Auth | Admin SDK 13.10.0, Firebase CLI 16.0.1 | Emulator cấp token guest/password và Admin SDK xác minh UID. Còn kiểm native và dev project thật. | apps/api/sl00.firebase.test.mjs |
| API | NestJS 11.2.14, Supertest 7.3.2 | 2/2 ca liveness/readiness, gồm DB không sẵn sàng trả 503 | apps/api/sl00.http.test.mjs |
| Dữ liệu | PostgreSQL 18.3, Prisma 7.10.1 | DDL mở đủ 32 bảng. Introspect 32 models. Migrate deploy lần đầu thành công, lần hai không còn migration chờ. Qua ca CHECK/index/row lock. | infra/prisma, apps/api/sl00.database.test.mjs |
| Jobs | pg-boss 12.43.0 | Worker riêng đã khởi động và dừng. Đã kiểm rollback outbox cùng giao dịch, rồi gửi, fetch và complete job ID trên PostgreSQL thật. Crash/replay nghiệp vụ thuộc SL04+. | apps/api/sl00.database.test.mjs |
| AI/STT | Groq SDK 1.6.0, model IDs từ runtime profile | Request shape với mock transport qua tool read, strict text, vision và STT. Entitlement, quota, provider strict thực tế và chất lượng chưa chạy. | apps/api/sl00.adapters.test.mjs |
| Asset/R2/push | Sharp 0.34.5, S3 SDK 3.1193.0, Expo Server SDK 4.0.0 | Decode ảnh mẫu đúng provenance, chuẩn hóa và ký URL fixture offline; kiểm định dạng token push. Native push/TTS và R2 thật chưa chạy. | apps/api/sl00.adapters.test.mjs, packages/design-tokens |
| Forecast | Open-Meteo | Profile fixture giữ weather live tắt. Viết và kiểm chuẩn hóa forecast ở SL05. | packages/contracts/spec/runtime_profile.json |

## Lệnh và kết quả

- **Đặc tả** · py tools/verify_package.py với PYTHONUTF8=1 chạy 38 kiểm tĩnh. Lần đầu trên Windows lỗi codec mặc định.
- **Workspace** · pnpm install --frozen-lockfile --strict-peer-dependencies --store-dir <spike-store> khóa direct deps chính xác và kiểm strict peer.
- **Mobile** · node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json và Expo prebuild --platform android --no-install thành công.
- **Database** · psql -v ON_ERROR_STOP=1 -f migration.sql, Prisma db pull, format, validate, migrate deploy hai lần và generate. node --test apps/api/sl00.database.test.mjs có 1 nhóm assertions đạt.
- **API, adapters và auth** · node --test cho sl00.http.test.mjs, sl00.adapters.test.mjs, sl00.firebase.test.mjs lần lượt qua 2, 3 và 1 bài kiểm.
- **Android Gradle 9.3.1** · :app:assembleDebug --offline --no-daemon --max-workers=2 -PreactNativeArchitectures=x86_64 dừng vì thiếu cache Google Services 4.4.4.

Migration SQL có SHA-256 trùng reference DDL a60d82100ebd930722ea60b5c0f5c5f11b1de3910057ce021e9e18f4153b9b5e. Prisma giữ mappings snake_case, SQL migration bảo toàn CHECK và partial indexes.

Tham chiếu toolchain [Expo SDK](https://docs.expo.dev/versions/latest/) · [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/) · [Prisma Node support](https://www.prisma.io/docs/orm/v7/reference/system-requirements) · [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth).

## Checklist để review GATE 0

- [x] Repo riêng cho SL00, schema/lockfile có thể tái tạo. SL01 tạm dừng ở nhánh riêng và backlog sản phẩm trên main giữ NOT_RUN.
- [x] Full frozen install và smoke PostgreSQL thực tế. Lệnh pnpm smoke:db:windows chạy migrate hai lần, worker check, row-lock/outbox và HTTP readiness.
- [x] Fixture Firebase Admin chạy với token guest/email-password. Đối chiếu model ID và strict schema công khai. Các mock adapters và seed được gắn provenance.
- [x] Docker Compose đã qua config --quiet. Digest chỉ mục ảnh PostgreSQL 18.3 đã đọc từ registry. Runtime database được kiểm trên PostgreSQL Windows riêng.
- [ ] Android dev build, mở APK và kiểm Firebase native, picker, micro, TTS cùng thông báo local trên Android.
- [ ] iOS dev build và mở trên simulator/iPhone. Plist demo và static-framework config đã resolve, chưa có host macOS chạy build.
- [ ] Xác minh dữ liệu truy cập/quota/Data Controls Groq, ngân sách, Firebase dev project, push và R2 live theo quyền dự án. Fixture profile vẫn tắt các cờ live.
- [ ] Chủ dự án kiểm báo cáo, xử lý blocker và xác nhận GATE 0.

Groq public registry có đủ ba model ID trong Phase 2. Strict structured output có tài liệu cho GPT-OSS 120B và Qwen 3.8 27B. Đây là bằng chứng ở mức tài liệu và fixture transport. [Model registry](https://console.groq.com/docs/models) · [Structured outputs](https://console.groq.com/docs/structured-outputs)
