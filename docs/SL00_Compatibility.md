# SL00 · Ma trận tương thích

| Lớp | Phiên bản hoặc cấu hình | Kết quả | Bằng chứng |
| --- | --- | --- | --- |
| Workspace | Windows, Node 24.18.0, pnpm 11.25.0, TypeScript 5.9.3 | Đã cài frozen strict peer dependencies sau khi khớp React/React DOM và chặn Firebase Web config postinstall | pnpm-lock.yaml, pnpm-workspace.yaml |
| Mobile | Expo 57.0.34, React Native 0.86.3, React 19.2.3, React Native Firebase 24.1.1 | Typecheck và Android prebuild đã chạy. Gradle offline thiếu google-services 4.4.4. Lượt online trong OneDrive qua được plugin, sau đó hết dung lượng khi emulator đang chạy hoặc gặp Ninja build.ninja still dirty. Build Gradle thành công ở thư mục ngắn. APK x86_64 đã cài và mở được Dev Launcher trên Android Emulator API 36. Còn các probe chạy JavaScript. | apps/mobile |
| iOS | Cùng lockfile | Expo introspect, plist Cloud, EAS và static linkage đã kiểm cấu trúc. Bundle Hermes ở lượt trước dùng fixture. Native build cần macOS/Xcode. | — |
| Auth | Admin SDK 13.10.0, Firebase CLI 16.0.1 | Auth Emulator và Cloud REST đều cấp token Anonymous/Email-Password. Admin SDK xác minh bằng đúng môi trường. Firebase native còn chờ. | apps/api/sl00.firebase.test.mjs |
| API | NestJS 11.2.14, Supertest 7.3.2 | 2/2 ca liveness/readiness, gồm DB không sẵn sàng trả 503 | apps/api/sl00.http.test.mjs |
| Dữ liệu | PostgreSQL 18.3, Prisma 7.10.1 | DDL mở đủ 32 bảng. Introspect 32 models. Migrate deploy lần đầu thành công, lần hai không còn migration chờ. Qua ca CHECK/index/row lock. | infra/prisma, apps/api/sl00.database.test.mjs |
| Jobs | pg-boss 12.43.0 | Worker riêng đã khởi động và dừng. Đã kiểm rollback outbox cùng giao dịch, rồi gửi, fetch và complete job ID trên PostgreSQL thật. Crash/replay nghiệp vụ thuộc SL04+. | apps/api/sl00.database.test.mjs |
| AI/STT | Groq SDK 1.6.0, model IDs từ runtime profile | Request shape với mock transport qua tool read, strict text, vision và STT. Entitlement, quota, provider strict thực tế và chất lượng chưa chạy. | apps/api/sl00.adapters.test.mjs |
| Asset/R2/push | Sharp 0.34.5, S3 SDK 3.1193.0, Expo Server SDK 4.0.0 | Decode ảnh mẫu đúng provenance, chuẩn hóa và ký URL fixture offline; kiểm định dạng token push. Native push/TTS và R2 thật chưa chạy. | apps/api/sl00.adapters.test.mjs, packages/design-tokens |
| Forecast | Open-Meteo | Profile fixture giữ weather live tắt. Viết và kiểm chuẩn hóa forecast ở SL05. | packages/contracts/spec/runtime_profile.json |

## Lệnh và kết quả

- **Đặc tả** · py tools/verify_package.py với PYTHONUTF8=1 chạy 38 kiểm tĩnh. Lần đầu trên Windows lỗi codec mặc định.
- **Kiểm lại sau thu hồi SL01** · pnpm build, pnpm check:mobile và pnpm test:adapters đều qua. API dựng lại chỉ sinh app.js và main.js. Đối chiếu 8 ảnh và 2 tệp fixture bằng SHA-256 với gói đặc tả.
- **Workspace** · pnpm install --frozen-lockfile --strict-peer-dependencies --store-dir <spike-store> khóa direct deps chính xác và kiểm strict peer.
- **Mobile** · node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json và Expo prebuild --platform android --no-install thành công.
- **Database** · psql -v ON_ERROR_STOP=1 -f migration.sql, Prisma db pull, format, validate, migrate deploy hai lần và generate. node --test apps/api/sl00.database.test.mjs có 1 nhóm assertions đạt.
- **API, adapters và auth** · node --test cho sl00.http.test.mjs, sl00.adapters.test.mjs, sl00.firebase.test.mjs lần lượt qua 2, 3 và 1 bài kiểm.
- **Android Gradle 9.3.1** · :app:assembleDebug --offline --no-daemon --max-workers=2 -PreactNativeArchitectures=x86_64 dừng vì thiếu cache Google Services 4.4.4.

Migration SQL có SHA-256 trùng reference DDL a60d82100ebd930722ea60b5c0f5c5f11b1de3910057ce021e9e18f4153b9b5e. Prisma giữ mappings snake_case, SQL migration bảo toàn CHECK và partial indexes.

Tham chiếu toolchain [Expo SDK](https://docs.expo.dev/versions/latest/) · [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/) · [Prisma Node support](https://www.prisma.io/docs/orm/v7/reference/system-requirements) · [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth).

## Checklist đối chiếu đặc tả · GATE 0

Nguồn đối chiếu là dòng SL00 trong Implementation_Backlog.csv, mục 3, 15–17 của IE307 Implementation Spec v1.0, mục mở GATE trong Verification_Plan.md, mục khóa môi trường trong Operations_Runbook.md và Seed_Wiring.md. Dấu tích chỉ áp dụng cho phạm vi ghi ngay trên từng mục. GATE 0 còn mở.

| Mã | Yêu cầu từ đặc tả | Phần đã làm và mức bằng chứng | Việc còn chờ |
| --- | --- | --- | --- |
| SL00.1 | Khởi tạo repo và khóa toolchain | **Đã kiểm local.** pnpm workspace có mobile, API, worker và các package domain, contracts, tokens, fixtures. Đã cài từ frozen lock với strict peer dependencies. TypeScript build và mobile typecheck chạy được. App chỉ có màn chẩn đoán môi trường. | Phần CI của runbook chưa có bằng chứng chạy. |
| SL00.2 | Development build Android và smoke native | **Đã build APK Cloud x86_64, chữ ký v2 đã xác minh.** Kết quả cài và mở launcher ở bảng Cloud bên dưới. [Manifest APK và SHA-256](Release_Manifest.json) · [Ảnh launcher fixture trước đó](evidence/sl00-android-dev-launcher.png) | Chạy JavaScript trên bản dev build để bấm các probe Firebase, picker, micro, TTS và thông báo local. SecureStore đã có dependency nhưng chưa có ca đọc/ghi native. |
| SL00.3 | Development build iOS và smoke native | **Đã kiểm cấu hình Cloud, EAS và static frameworks.** Lượt trước đã xuất bundle Hermes với fixture. [Manifest](Release_Manifest.json) | Build và chạy development client trên macOS/Xcode hoặc runner đã được phép, rồi ghi thiết bị, OS và kết quả probe. |
| SL00.4 | Firebase dev project hoặc emulator | **Đã chạy Auth Emulator và Firebase Cloud REST độc lập.** Cloud ADC, token, refresh, cleanup và verifier loopback qua smoke. | Xác minh Firebase SDK native trên hai nền tảng. |
| SL00.5 | PostgreSQL thật, Prisma và khóa giao dịch | **Đã chạy.** Migration/reference DDL cùng SHA-256, tạo 32 bảng. Hai lần migrate lần lượt áp dụng và báo hết migration chờ. Kiểm CHECK, partial index và row lock bằng hai connection. Health API trả 503 khi DB unavailable. [Migration](../infra/prisma/migrations/20261219000000_baseline/migration.sql) · [Test DB](../apps/api/sl00.database.test.mjs) | Kiểm race, recovery và idempotency của nghiệp vụ booking theo các slice tiếp theo. |
| SL00.6 | pg-boss và transactional outbox | **Đã chạy trên PostgreSQL thật.** Worker fixture kết nối được. Test buộc transaction lỗi để kiểm rollback outbox, sau đó gửi, lấy và hoàn tất job. | Replay, crash recovery và nghiệp vụ worker sẽ được kiểm khi các chức năng tương ứng có implementation. |
| SL00.7 | Groq model, strict JSON, vision và STT | **Đã đối chiếu tài liệu và chạy fixture transport.** Model IDs giữ nguyên. Đã kiểm request shape của tool read, strict text/vision và STT. [Test adapter](../apps/api/sl00.adapters.test.mjs) | Smoke gọi thực theo project đã cấp quyền, xác minh entitlement, quota, Data Controls, giá và giới hạn chi phí. Invoice/usage và chất lượng model chưa có bằng chứng runtime. |
| SL00.8 | Expo push, TTS và adapter liên quan | **Mức fixture.** Đã kiểm định dạng Expo push token và ký URL R2 offline. Native TTS, notification, ảnh và micro có probe. Weather live tắt trong profile. | Chạy probe trên thiết bị với Metro. Gửi push thật và kiểm ticket/receipt khi có quyền dự án. R2 bucket thật chưa kiểm. |
| SL00.9 | Licensed seed và provenance | **Đã kiểm nguồn fixture.** Giữ seed và UUID map từ gói đặc tả, 8 ảnh so khớp SHA-256 và có manifest provenance. Đã giải mã/chuẩn hóa ảnh thử. [Provenance](../packages/design-tokens/Asset_Provenance.csv) | Kiểm provenance/quyền sử dụng riêng nếu đưa dữ liệu mới vào project. Bộ mẫu audio/ảnh có nhãn cho evaluation và kiểm nghiệp vụ bằng bộ seed đầy đủ chưa có bằng chứng. |
| SL00.10 | Log, build ID, lockfile, quota, Data Controls và chi phí | **Đã ghi phần local.** Manifest có commit, phiên bản, Android APK và SHA-256, trạng thái iOS và digest image PostgreSQL. Docker Compose qua kiểm cấu hình. [Manifest](Release_Manifest.json) | Chưa có Docker runtime tại máy này. Xác minh quyền build/project, quota, Data Controls, usage/cost và ngân sách trước khi bật live. |
| SL00.11 | Chủ dự án xác nhận GATE 0 | **Đang chờ.** Repo hoạt động chỉ có SL00. Giữ 70 UAC và 179 trạng thái ở NOT_RUN cho nghiệm thu implementation. | Anh review bằng chứng và xác nhận GATE 0 sau khi xử lý các blocker. SL01 trở đi chờ quyết định này. |

### Thứ tự kiểm khi tiếp tục

1. Chạy hai probe Cloud bằng APK hiện hành và Metro theo hướng dẫn bên dưới. Kiểm probe Emulator riêng với APK fixture, rồi ghi kết quả picker, micro, TTS, thông báo local, SecureStore và trạng thái quyền.
2. Dựng iOS development build và lặp lại bộ probe trên simulator/iPhone. Lưu bundle Hermes fixture và kiểm plist Cloud làm bằng chứng chuẩn bị.
3. Trong môi trường dự án đã cấp quyền, xác nhận Groq, Expo push và R2. Ghi quota theo model, Data Controls, pricing version và giới hạn chi phí. Chỉ gọi inference live khi đã có phê duyệt phù hợp.
4. Review nguồn dữ liệu/ảnh và phạm vi evaluation, ghi lại kết quả CI nếu được cấu hình, rồi cập nhật manifest và quyết định GATE 0.

Groq public registry có đủ ba model ID trong Phase 2. Strict structured output có tài liệu cho GPT-OSS 120B và Qwen 3.8 27B. Đây là bằng chứng tài liệu và fixture transport. [Model registry](https://console.groq.com/docs/models) · [Structured outputs](https://console.groq.com/docs/structured-outputs)

## Bằng chứng lịch sử · fixture trước Firebase Cloud spike

- Đã chạy Gradle :app:assembleDebug --no-daemon --max-workers=4 -PreactNativeArchitectures=x86_64 từ projection C:/Users/ACER/i07. Kết quả BUILD SUCCESSFUL trong 8m 58s. APK có 96.798.031 byte. Manifest giữ SHA-256 và đường dẫn lịch sử. APK fixture không còn tại đường dẫn đó trong workspace hiện tại.
- Đối chiếu 9 file cấu hình Android sinh ra giữa projection và nhánh chính. Cả 9 khớp SHA-256. Chênh lệch lock chỉ thêm Expo Build Properties với tùy chọn iOS. Phiên bản SDK dùng thực tế xem apk badging và manifest.
- Expo config --type introspect và Expo export --platform ios qua trên Windows. Native dev build iOS cần macOS/Xcode để kiểm module Firebase và các quyền thiết bị.
- Ở lượt fixture này chưa dùng Firebase Cloud. Kết quả Cloud hiện hành ở mục bên dưới.
- Phiên kiểm duyệt tự động từ chối hai lệnh mở Metro dev server loopback, kể cả tùy chọn offline. Công cụ chỉ trả thông báo blocked by policy. Chưa dùng Metro để xác minh các probe JavaScript/native trong APK ở phiên này.

APK đã cài trên sdk_gphone64_x86_64 API 36, am start trả Status: ok và DevLauncherActivity ở foreground. Emulator có hộp System UI không phản hồi trong lần mở lạnh. Hộp hệ thống biến mất sau thao tác Wait, ứng dụng tiếp tục ở Dev Launcher. [Ảnh bằng chứng](evidence/sl00-android-dev-launcher.png).

## Firebase Cloud Integration Spike · Kết quả hiện hành

Project ID `travi-mobile-24db8` và định danh Android/iOS `com.travi.ie307` đã đối chiếu từ cấu hình thực tế. Các cấu hình mobile nằm ở `apps/mobile/google-services.json` và `apps/mobile/GoogleService-Info.plist`. Backend nạp ADC từ đường dẫn ngoài repo qua `GOOGLE_APPLICATION_CREDENTIALS`. Spark là thông tin do chủ dự án cung cấp. Spike sử dụng Firebase Auth đã được cấu hình và giữ nguyên IAM, billing, định danh và dependency lockfile.

| Ca kiểm | Môi trường | Trạng thái | Bằng chứng |
| --- | --- | --- | --- |
| Metadata Android, iOS và ADC | Cấu hình Cloud thực tế | PASS | Cùng project ID. Package và bundle ID khớp Expo. ADC có kiểu service account, nằm ngoài repo/OneDrive. |
| Phòng commit nhầm | Git local | PASS | `git check-ignore -v` khớp hai file mobile và tên mẫu Admin SDK, `firebase-admin`, `service-account`. `git ls-files` không trả file tương ứng. |
| Guard Cloud từ chối biến emulator | Backend local | PASS | Verifier dừng với exit 1 ngay khi thấy `FIREBASE_AUTH_EMULATOR_HOST`. |
| Khởi tạo Admin ADC | Cloud | PASS | Admin SDK nạp ADC đúng project. |
| Đăng nhập Anonymous | Cloud REST | PASS | Firebase Auth cấp phiên ẩn danh. |
| Đăng ký Email/Password | Cloud REST | PASS | Tạo tài khoản test riêng. |
| Đăng nhập Email/Password | Cloud REST | PASS | Sign-in trở lại cùng UID. |
| Cấp và xác minh ID token | Cloud REST → Admin SDK | PASS | Admin xác minh token của hai provider, đúng UID và project. |
| IAM tra cứu tài khoản test | Cloud Admin SDK | PASS | `getUser` đọc đúng tài khoản đã tạo. Phạm vi vai trò IAM được gán chưa kiểm kê. |
| Token sai project | Cloud REST → Admin SDK | PASS | Token hợp lệ bị verifier cấu hình với project kỳ vọng khác từ chối. Spike chỉ tạo đối tượng Admin thứ hai trong tiến trình. |
| Token bị sửa chữ ký | Cloud REST → Admin SDK | PASS | Admin SDK từ chối chữ ký đã bị thay đổi. |
| Token sai định dạng | Cloud REST → Admin SDK | PASS | Admin SDK từ chối giá trị không có cấu trúc JWT. |
| Refresh ID token | Secure Token API → Admin SDK | PASS | Token làm mới đúng project/UID và qua Admin SDK. |
| Sign-out ở client REST | Cloud REST spike | PASS | Session được bỏ khỏi bộ nhớ tiến trình. Thu hồi phiên phía server nằm ngoài ca này. |
| Token hợp lệ qua verifier loopback | Cloud REST → backend local | PASS | HTTP 200, `verified=true`. |
| Token lỗi qua verifier loopback | Backend local | PASS | HTTP 401. |
| IAM xóa và dọn dữ liệu test | Cloud Admin SDK | PASS | Lần chạy đầy đủ tạo 2, Admin xóa 2, fallback 0. Lượt smoke đầu cũng tạo 2 và Admin xóa đủ 2. |
| Regression Anonymous và Email/Password | Firebase Auth Emulator | PASS | `node --test apps/api/sl00.firebase.test.mjs` qua 1 bài kiểm cả hai provider và Admin SDK trên instance local đã lắng nghe cổng 9099. |
| Expo/RNFirebase và Cloud client config Android | Android cấu trúc | PASS | Prebuild tạo native config đúng project/package. Gradle chạy `processDebugGoogleServices`. |
| APK Android Development Client | Android native build | PASS | Gradle `:app:assembleDebug` thành công trong 7m 21s. APK 0.0.1 (1), x86_64, target API 36, chữ ký v2 hợp lệ. SHA-256 ở manifest. |
| Boot AVD Travi_Android | Android Emulator | BLOCKED | Emulator báo thiếu dung lượng khi ổ C còn khoảng 1,4 GB. Công cụ cũng từ chối lệnh dọn trung gian Gradle trong thư mục build riêng. |
| Cài APK và mở Dev Launcher | Android native runtime | NOT_RUN | Chờ AVD boot hoặc thiết bị x86_64 tương thích. Bằng chứng Dev Launcher fixture ở lượt trước. |
| Metro loopback | Công cụ Windows | BLOCKED | Công cụ từ chối mở Expo development server và báo `blocked by policy`. |
| Anonymous và cấp token | Android native Firebase | NOT_RUN | Chờ tải màn chẩn đoán qua Metro. |
| Đăng ký, sign-in và sign-out Email/Password | Android native Firebase | NOT_RUN | Chờ tải màn chẩn đoán qua Metro. |
| Force-refresh và backend xác minh token native | Android native Firebase → backend local | NOT_RUN | Smoke REST qua loopback đã chạy ở dòng riêng. |
| Xóa tài khoản từ Native SDK | Android native Firebase | NOT_RUN | Hai probe native chưa tạo tài khoản. |
| Expo / plist Cloud / EAS profiles | iOS cấu trúc | PASS | Expo introspect khớp bundle ID và plist thực, static frameworks, profiles `development` và `development-simulator`. |
| Development build iOS | iOS native build | BLOCKED | Môi trường Windows, chưa có runner macOS/Xcode được phép dùng. |
| Firebase native iOS | iOS native runtime | NOT_RUN | Chờ development build trên macOS. |

APK dựng từ commit `026115f` qua `scripts/build-android-sl00.ps1 -Cloud`. Probe loopback ở commit `9035bea`. [Manifest](Release_Manifest.json) giữ hash và metadata build. Lệnh đã chạy gồm `pnpm build`, `pnpm check:mobile`, `node apps/api/sl00.firebase-cloud.mjs --with-loopback`, `node --test apps/api/sl00.firebase.test.mjs` và `expo config --type introspect --json`. Báo cáo chỉ giữ trạng thái đã lọc. Thiết lập Admin và giá trị biến môi trường theo [Firebase Admin SDK](https://firebase.google.com/docs/admin/setup), [xác minh ID token](https://firebase.google.com/docs/auth/admin/verify-id-tokens) và [Auth REST API](https://firebase.google.com/docs/reference/rest/auth).

### Chạy tiếp hai probe Android trên máy anh

Nếu cần dựng lại APK, chạy `./scripts/build-android-sl00.ps1 -Cloud -BuildRoot 'C:/Users/ACER/ie07cloud-next'` từ root repo sau khi đặt `FIREBASE_PROJECT_ID=travi-mobile-24db8` và biến SDK Android, rồi thay đường dẫn build trong các lệnh cài và Metro.

1. Từ root repo, mở một PowerShell và chạy verifier. Khi được hỏi, nhập **đường dẫn** đến file ADC local ngoài repo. Cửa sổ sẽ báo `loopback ready`.

   ```powershell
   pnpm build
   $env:FIREBASE_AUTH_EMULATOR_HOST = $null
   $env:FIREBASE_AUTH_MODE = 'cloud'
   $env:FIREBASE_PROJECT_ID = 'travi-mobile-24db8'
   $env:GOOGLE_APPLICATION_CREDENTIALS = Read-Host 'Duong dan ADC local'
   node apps/api/dist/firebase-cloud-spike-server.js
   ```

2. Giải phóng dung lượng trên ổ C để Android Studio khởi động emulator. Khởi động AVD API 36 `Travi_Android` trong Android Studio. Từ PowerShell khác, xác định serial bằng `adb devices`, rồi cài APK Cloud tại đường dẫn trong manifest. Ví dụ dưới dùng serial `emulator-5554` và thư mục build của spike.

   ```powershell
   adb -s emulator-5554 install -r C:/Users/ACER/ie07cloud/apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
   adb -s emulator-5554 reverse tcp:8081 tcp:8081
   adb -s emulator-5554 reverse tcp:8090 tcp:8090
   Set-Location C:/Users/ACER/ie07cloud/apps/mobile
   $env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL = $null
   $env:EXPO_PUBLIC_SL00_FIREBASE_MODE = 'cloud'
   $env:EXPO_PUBLIC_SL00_FIREBASE_VERIFY_URL = 'http://127.0.0.1:8090/__sl00/firebase/cloud/verify'
   node ../../node_modules/expo/bin/cli start --dev-client --localhost --port 8081
   ```

3. Mở IE307 Compatibility trong emulator, chọn hoặc nhập `http://127.0.0.1:8081` ở Dev Launcher. Bấm **Cloud · Anonymous**. Sau đó nhập mật khẩu dùng một lần, ít nhất 16 ký tự, và bấm **Cloud · Email/Password**. Mỗi ca đạt khi màn hình báo backend đã xác minh và tài khoản test đã xóa. Nếu báo cần kiểm tra dọn, dừng chạy thêm và kiểm mục Authentication → Users qua Console, giới hạn ở tài khoản test của spike.
4. Dừng Metro và verifier bằng Ctrl+C sau khi kiểm. Ghi model/API level, hash APK và kết quả hai ca. Mở iOS simulator trên máy macOS có Xcode, đặt plist Cloud local, rồi dùng `pnpm exec expo run:ios` từ `apps/mobile`. Có thể chọn sử dụng profile `development-simulator` trên runner đã được cấp quyền. Bộ kiểm iOS runtime chờ một build thực tế.
