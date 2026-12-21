# TraVi Mobile · IE307

Monorepo Phase 4 theo đặc tả IE307 Implementation v1.0, tech stack Phase 2 và UI Final Phase 3. Điểm bắt đầu hiện hành là [checkpoint SL00](CHECKPOINT.md).

## Cấu trúc

| Đường dẫn | Trách nhiệm |
| --- | --- |
| apps/mobile | Expo Router và màn chẩn đoán development build |
| apps/api | NestJS liveness/readiness và cấu hình Prisma |
| apps/worker | Khởi động thử pg-boss trên database fixture |
| packages/domain | Biên dùng chung API/worker cho các slice nghiệp vụ |
| packages/contracts | OpenAPI và các AI schema, registry, runtime profile |
| packages/design-tokens | Token và asset theo provenance Phase 3 |
| packages/test-fixtures | Seed tổng hợp và ánh xạ UUID |
| infra | PostgreSQL Compose và SQL migrations do Prisma quản lý |
| docs | ADR, backlog, UAC, ma trận tương thích và manifest build |

## Kiểm môi trường

Dùng Node 24 và pnpm 11.25.0. Dependency kiểm bằng lockfile và strict peer dependencies.

```powershell
pnpm install --frozen-lockfile --strict-peer-dependencies
pnpm build
pnpm check:mobile
pnpm test:adapters
pnpm smoke:db:windows
```

Lệnh smoke trên Windows tạo cluster SCRAM riêng, migrate hai lần, khởi động thử worker, kiểm giao dịch và HTTP health, rồi dừng cluster. Compose là phương án PostgreSQL local trên máy có Docker. Cấu hình mẫu nằm ở .env.example.

Chạy Firebase Auth Emulator với project demo:

```powershell
npm exec --yes --package firebase-tools@16.0.1 -- firebase emulators:start --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json
```

Trong terminal khác, đặt FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 và chạy node --test apps/api/sl00.firebase.test.mjs. Tạo Android config giả lập bằng node scripts/prepare-android-fixture.mjs. Đặt EXPO_PUBLIC_FIREBASE_EMULATOR_URL=http://10.0.2.2:9099 để kiểm từ Android Emulator. Dùng pnpm --filter @ie307/mobile exec expo run:android từ đường dẫn ngắn trên Windows. iOS cần macOS và Xcode.

Màn chẩn đoán kiểm Firebase SDK, permission và các module native theo thao tác rõ ràng. Các cờ inference, thời tiết live và push mặc định tắt trong fixture profile.

Trên macOS, chạy node scripts/prepare-ios-fixture.mjs, khởi động Firebase Auth Emulator và đặt EXPO_PUBLIC_FIREBASE_EMULATOR_URL=http://127.0.0.1:9099 cho iOS Simulator. Dùng pnpm --filter @ie307/mobile exec expo run:ios để tạo development build. Profile EAS development và development-simulator chỉ là cấu hình, chưa chạy build cloud. Môi trường Firebase thật dùng plist của dev project, tách khỏi fixture.

Windows có thể dựng APK từ Git commit vào đường dẫn ngắn để tránh lỗi Ninja trên OneDrive. Lệnh ./scripts/build-android-sl00.ps1 có tham số BuildRoot và Architecture. Kiểm lại kết quả ở [ma trận SL00](docs/SL00_Compatibility.md). [Mapping 179 trạng thái](docs/UI_State_Implementation_Matrix.csv) và [API conventions](packages/contracts/spec/API_Conventions.md) sẵn cho bước sau khi duyệt GATE.
