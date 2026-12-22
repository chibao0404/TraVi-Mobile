> Owner closed GATE 0 with E1–E6 carry-overs on 2026-12-21. See [current status](../CHECKPOINT.md). Historical measurements below remain unchanged.

# SL00 · Ma trận tương thích

## Đối chiếu GATE 0 sau B05.4

**B05.4 FINAL / PARTIAL PASS.** Linux 25/25. iOS host và app HTTP 200, SDK configuration chưa có native ack. Anonymous, SecureStore và TTS FAIL. Password BLOCKED. Relaunch NOT_RUN. Root causes UNCONFIRMED. [Run và probe](SL00_iOS_CI.md) · [Manifest](Release_Manifest.json). Đã hết lượt CI. Chi phí thực sau lượt cuối chưa xác minh.

Phạm vi nghiệm thu là spike SL00. Owner đã duyệt chuyển tiếp E1–E6, giữ nguyên tiêu chí nghiệm thu. Baseline v1.1 chờ duyệt. SL01 DESIGN_APPROVED / NOT_STARTED. Cả 70 UAC và 179 trạng thái UI vẫn chờ kiểm nghiệm thu sản phẩm. [Backlog](Implementation_Backlog.csv) · [Manifest](Release_Manifest.json)

| Mục | Mức kiểm chứng | Phần còn mở |
|---|---|---|
| SL00.1 Toolchain | PASS frozen lock strict, build, typecheck, Linux CI | Chốt profile v1.1 |
| SL00.2 Android | PASS AVD 14/14, gồm xác nhận âm thanh của owner | Thiết bị thật E3–E5 |
| SL00.3 iOS | PASS build/install/startup trên Simulator B05.4. Anonymous, SecureStore và TTS FAIL. Password BLOCKED. [Kết quả B05.4](SL00_iOS_CI.md) | E1, E3–E5 |
| SL00.4 Firebase | PASS Auth Emulator và Admin, Cloud smoke, Android native. Mức xác minh iOS theo báo cáo B05.4 | E1 |
| SL00.5 PostgreSQL | PASS migration hai lần, constraint, partial index, row lock, health | SL04 GATE 1 kiểm race và UNKNOWN nghiệp vụ |
| SL00.6 pg-boss | PASS rollback, commit, dispatch và complete fixture | SL04 GATE 1 kiểm crash/replay và idempotency |
| SL00.7 Groq | Có FAIL lịch sử 7 PASS/5 FAIL, retest 7 PASS/10 FAIL. Qwen hẹp 3/3. Whisper human-02 PASS, human-03 FAIL, lời nhớ về ASR chưa kiểm độc lập | E2, E3, E4 |
| SL00.8 Adapter | R2 9/9, Android push 17/17, ticket và receipt 3/3, TTS AVD PASS | E3–E5, thời tiết theo SL05 GATE 2 |
| SL00.9 Seed | PASS đối chiếu 8 ảnh, seed, UUID và [nguồn](../packages/design-tokens/Asset_Provenance.csv) | E4, SL02 GATE 1 kiểm dữ liệu thực và quyền trước khi thêm nguồn |
| SL00.10 Quota và chi phí | Có SHA, logs lọc, dashboard trước lượt cuối, Data Controls theo xác nhận owner | E2, E6 |
| SL00.11 Owner | OPEN | Duyệt candidate, v1.1 và GATE 0 |

### E1–E6 · owner đã duyệt chuyển tiếp, còn phải kiểm

| ID | Thiếu sót và tác động | Mức độ | Giảm thiểu và phép thử bắt buộc tại slice tương ứng |
|---|---|---|---|
| E1 | Anonymous và SecureStore FAIL trên Simulator, password BLOCKED. Chưa xác minh iOS thật và Cloud native. Rủi ro mất phiên hoặc sai danh tính | Cao | Chặn nghiệm thu E01 đến khi SL01 GATE 1 ghi riêng từng substage native, mã lỗi đã lọc và kiểm guest, password, refresh, sai UID, đăng xuất, lưu và xóa sau mở lại, detach trên iOS với tài khoản thử được duyệt |
| E2 | Chưa chốt quota theo workload và policy AI, nguy cơ vượt hạn mức hoặc trả lời sai | Cao | Giữ fixture mặc định. SL06 GATE 2 kiểm admission, deadline, 429, fallback, schema, evidence, Data Controls và cấm ghi qua AI trước khi mở live |
| E3 | TTS Simulator FAIL, mic, thu/phát và tiếng Việt trên máy thật, human-03 lỗi và human-06 chưa kiểm vòng cuối, nguy cơ sai ngày | Cao | SL07 GATE 3 kiểm E07.01–07 trên iOS và Android thật, so transcript theo corpus có nhãn, xác nhận ngày trước hành động, TTS stop và recovery |
| E4 | Picker, camera, catalog candidate và corpus ảnh chưa đủ, nguy cơ sai nguồn/phạm vi | Cao | Khóa provenance trước dùng. SL08 GATE 3 kiểm 40 ảnh có nhãn, F07 chọn/đổi/hủy, quyền, cleanup và phân tách ảnh phòng với ảnh tham chiếu |
| E5 | APNs và thông báo thật trên iPhone/iPad chưa kiểm, nguy cơ lỡ hoặc mở sai sự kiện | Cao | SL09 GATE 4 kiểm opt-in, từ chối quyền, binding, receipt, foreground, background, cold start, replay và suppression với thiết bị và quyền riêng được duyệt |
| E6 | Billing sau lượt cuối và độ phủ release chưa được xác nhận | Vừa | Đối chiếu hóa đơn khi dashboard cập nhật, giữ chặn overage. SL10 GATE 5 kiểm hồ sơ chi phí, 70 UAC, ma trận UI và thiết bị, accessibility, offline, backup/restore trước release |

Các mốc trên theo backlog đã duyệt chuyển tiếp. Mỗi lần kiểm iOS về sau cần duyệt riêng tại slice tương ứng. Không có B05.5.

## Lịch sử · superseded

Các bảng từ đây ghi nhận từng thời điểm. Trạng thái hiện hành nằm ở đầu tài liệu.

| Lớp | Phiên bản hoặc cấu hình | Kết quả | Bằng chứng |
| --- | --- | --- | --- |
| Workspace | Windows, Node 24.18.0, pnpm 11.25.0, TypeScript 5.9.3 | Đã cài frozen strict peer dependencies sau khi khớp React/React DOM và chặn Firebase Web config postinstall | pnpm-lock.yaml, pnpm-workspace.yaml |
| Mobile | Expo 57.0.34, React Native 0.86.3, React 19.2.3, React Native Firebase 24.1.1 | Typecheck và Android prebuild đã chạy. Gradle offline thiếu google-services 4.4.4. Lượt online trong OneDrive qua được plugin, sau đó hết dung lượng khi emulator đang chạy hoặc gặp Ninja build.ninja still dirty. Build Gradle thành công ở thư mục ngắn. APK x86_64 đã cài và mở được Dev Launcher trên Android Emulator API 36. Còn các probe chạy JavaScript. | apps/mobile |
| iOS | Cùng lockfile | Expo introspect, plist Cloud, EAS và static linkage đã kiểm cấu trúc. Bundle Hermes ở lượt trước dùng fixture. Native build cần macOS/Xcode. | — |
| Auth | Admin SDK 13.10.0, Firebase CLI 16.0.1 | Auth Emulator và Cloud REST đều cấp token Anonymous/Email-Password. Admin SDK xác minh bằng đúng môi trường. Firebase native còn chờ. | apps/api/sl00.firebase.test.mjs |
| API | NestJS 11.2.14, Supertest 7.3.2 | 2/2 ca liveness/readiness, gồm DB không sẵn sàng trả 503 | apps/api/sl00.http.test.mjs |
| Dữ liệu | PostgreSQL 18.3, Prisma 7.10.1 | DDL mở đủ 32 bảng. Introspect 32 models. Migrate deploy lần đầu thành công, lần hai không còn migration chờ. Qua ca CHECK/index/row lock. | infra/prisma, apps/api/sl00.database.test.mjs |
| Jobs | pg-boss 12.43.0 | Worker riêng đã khởi động và dừng. Đã kiểm rollback outbox cùng giao dịch, rồi gửi, fetch và complete job ID trên PostgreSQL thật. Crash/replay nghiệp vụ thuộc SL04+. | apps/api/sl00.database.test.mjs |
| AI/STT | Groq SDK 1.6.0, model IDs từ runtime profile | Cloud v2 giữ 7 PASS / 5 FAIL. Diagnostic độc lập 7 PASS / 10 FAIL sau khi tách schema và ngữ nghĩa. | apps/api/sl00.adapters.test.mjs |
| Asset/R2/push | Sharp 0.34.5, S3 SDK 3.1193.0, Expo Server SDK 4.0.0 | R2 private fixture spike PASS 9/9, cleanup 404. Đã kiểm decode ảnh và định dạng token push. Native push/TTS còn chờ. | apps/api/sl00.adapters.test.mjs, packages/design-tokens |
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

## Checklist lịch sử trước các spike · GATE 0

Nguồn đối chiếu là dòng SL00 trong Implementation_Backlog.csv, mục 3, 15–17 của IE307 Implementation Spec v1.0, mục mở GATE trong Verification_Plan.md, mục khóa môi trường trong Operations_Runbook.md và Seed_Wiring.md. Dấu tích chỉ áp dụng cho phạm vi ghi ngay trên từng mục. GATE 0 còn mở.

| Mã | Yêu cầu từ đặc tả | Phần đã làm và mức bằng chứng | Việc còn chờ |
| --- | --- | --- | --- |
| SL00.1 | Khởi tạo repo và khóa toolchain | **Đã kiểm local.** pnpm workspace có mobile, API, worker và các package domain, contracts, tokens, fixtures. Đã cài từ frozen lock với strict peer dependencies. TypeScript build và mobile typecheck chạy được. App chỉ có màn chẩn đoán môi trường. | Phần CI của runbook chưa có bằng chứng chạy. |
| SL00.2 | Development build Android và smoke native | **Đã build APK Cloud x86_64, chữ ký v2 đã xác minh.** Kết quả cài và mở launcher ở bảng Cloud bên dưới. [Manifest APK và SHA-256](Release_Manifest.json) · [Ảnh launcher fixture trước đó](evidence/sl00-android-dev-launcher.png) | Chạy JavaScript trên bản dev build để bấm các probe Firebase, picker, micro, TTS và thông báo local. SecureStore đã có dependency nhưng chưa có ca đọc/ghi native. |
| SL00.3 | Development build iOS và smoke native | **Đã kiểm cấu hình Cloud, EAS và static frameworks.** Lượt trước đã xuất bundle Hermes với fixture. [Manifest](Release_Manifest.json) | Build và chạy development client trên macOS/Xcode hoặc runner đã được phép, rồi ghi thiết bị, OS và kết quả probe. |
| SL00.4 | Firebase dev project hoặc emulator | **Đã chạy Auth Emulator và Firebase Cloud REST độc lập.** Cloud ADC, token, refresh, cleanup và verifier loopback qua smoke. | Xác minh Firebase SDK native trên hai nền tảng. |
| SL00.5 | PostgreSQL thật, Prisma và khóa giao dịch | **Đã chạy.** Migration/reference DDL cùng SHA-256, tạo 32 bảng. Hai lần migrate lần lượt áp dụng và báo hết migration chờ. Kiểm CHECK, partial index và row lock bằng hai connection. Health API trả 503 khi DB unavailable. [Migration](../infra/prisma/migrations/20261219000000_baseline/migration.sql) · [Test DB](../apps/api/sl00.database.test.mjs) | Kiểm race, recovery và idempotency của nghiệp vụ booking theo các slice tiếp theo. |
| SL00.6 | pg-boss và transactional outbox | **Đã chạy trên PostgreSQL thật.** Worker fixture kết nối được. Test buộc transaction lỗi để kiểm rollback outbox, sau đó gửi, lấy và hoàn tất job. | Replay, crash recovery và nghiệp vụ worker sẽ được kiểm khi các chức năng tương ứng có implementation. |
| SL00.7 | Groq model, strict JSON, vision và STT | **Đã chạy fixture, adapter và Cloud.** Models 2/2 PASS, GPT-OSS 3/3 PASS, Qwen 1/4 PASS, Whisper 1/3 PASS. [Ma trận Groq v2](#groq-cloud-integration-spike--kết-quả-hiện-hành) · [Retest](#groq-cloud-diagnostic-retest) | Review usage và quota vận hành, đánh giá chất lượng trên corpus có nhãn. ZDR do chủ dự án xác nhận. |
| SL00.8 | Expo push, TTS và adapter liên quan | **R2 Cloud PASS 9/9.** Signed PUT/HEAD/GET, presigned GET, kiểm anonymous và cleanup đã có evidence. Expo push token ở mức fixture. | Chạy TTS, thông báo, ảnh và micro trên thiết bị. Gửi push thật và kiểm ticket/receipt khi có quyền dự án. |
| SL00.9 | Licensed seed và provenance | **Đã kiểm nguồn fixture.** Giữ seed và UUID map từ gói đặc tả, 8 ảnh so khớp SHA-256 và có manifest provenance. Đã giải mã/chuẩn hóa ảnh thử. [Provenance](../packages/design-tokens/Asset_Provenance.csv) | Kiểm provenance/quyền sử dụng riêng nếu đưa dữ liệu mới vào project. Bộ mẫu audio/ảnh có nhãn cho evaluation và kiểm nghiệp vụ bằng bộ seed đầy đủ chưa có bằng chứng. |
| SL00.10 | Log, build ID, lockfile, quota, Data Controls và chi phí | **Đã ghi phần local.** Manifest có commit, phiên bản, Android APK và SHA-256, trạng thái iOS và digest image PostgreSQL. Docker Compose qua kiểm cấu hình. [Manifest](Release_Manifest.json) | Chưa có Docker runtime tại máy này. Xác minh quyền build/project, quota, Data Controls, usage/cost và ngân sách trước khi bật live. |
| SL00.11 | Chủ dự án xác nhận GATE 0 | **Đang chờ.** Repo hoạt động chỉ có SL00. Giữ 70 UAC và 179 trạng thái ở NOT_RUN cho nghiệm thu implementation. | Anh review bằng chứng và xác nhận GATE 0 sau khi xử lý các blocker. SL01 trở đi chờ quyết định này. |

### Thứ tự kiểm khi tiếp tục

1. Chạy hai probe Cloud bằng APK hiện hành và Metro theo hướng dẫn bên dưới. Kiểm probe Emulator riêng với APK fixture, rồi ghi kết quả picker, micro, TTS, thông báo local, SecureStore và trạng thái quyền.
2. Dựng iOS development build và lặp lại bộ probe trên simulator/iPhone. Lưu bundle Hermes fixture và kiểm plist Cloud làm bằng chứng chuẩn bị.
3. Review quota và kết quả Groq, rồi hoàn tất Expo push khi có cấu hình. R2 fixture spike đã hoàn tất. Ghi quota theo model, Data Controls, pricing version và giới hạn chi phí. Chỉ gọi inference live khi đã có phê duyệt phù hợp.
4. Review nguồn dữ liệu/ảnh và phạm vi evaluation, ghi lại kết quả CI nếu được cấu hình, rồi cập nhật manifest và quyết định GATE 0.

Groq public registry có đủ ba model ID trong Phase 2. Strict structured output có tài liệu cho GPT-OSS 120B và Qwen 3.8 27B. Năng lực thực tế theo từng fixture Cloud ở ma trận Groq bên dưới. [Model registry](https://console.groq.com/docs/models) · [Structured outputs](https://console.groq.com/docs/structured-outputs)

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

## Groq Cloud Integration Spike · Kết quả hiện hành

Tên project, tên khóa v2, Personal, Free Plan và ZDR bật theo xác nhận của anh trên Console. Lượt này nạp credential trực tiếp từ file local ngoài repo sau khi bỏ biến kế thừa trong hai tiến trình chạy. Models API trả HTTP 200 và liệt kê đúng ba model cần kiểm. Đối chứng khóa giả trả HTTP 401. ZDR chưa kiểm trực tiếp trên Console. [Groq Data Controls](https://console.groq.com/docs/your-data) · [Model permissions](https://console.groq.com/docs/model-permissions)

- **Bằng chứng Cloud hiện hành** · 12 request gồm 2 Models API và 10 inference/multipart. Models 2/2 PASS, GPT-OSS 3/3 PASS, Qwen 1/4 PASS, Whisper 1/3 PASS. [Evidence theo từng lượt](evidence/sl00-groq-cloud-v2.json)
- **Bằng chứng lịch sử** · Checkpoint bfe8f79 ghi lần dùng khóa cũ trả 401 và dừng trước inference. Lượt v2 có xác thực độc lập trước khi chạy các suite model.
- **Kế hoạch đã lập trước khi gọi** · Tối đa 2 request Models, 3 GPT, 4 Qwen và 3 Whisper. Gọi tuần tự, dừng khi quota từ chối, tắt SDK retry cho Cloud. [Kế hoạch và ngân sách](SL00_Groq_Test_Plan.md)
- **Baseline** · Groq SDK 1.6.0 được khóa. Ba model IDs, schema, profile và các flag fixture giữ theo đặc tả. CLI opt-in đọc `GROQ_API_KEY` backend-only từ file local hoặc environment và cố định endpoint HTTPS của Groq. Không có secret, Authorization header, prompt/model transcript, ảnh hay audio payload trong báo cáo. Dữ liệu gửi gồm fixture thiết kế và giọng Việt tổng hợp offline.
- **Tài liệu provider** · GPT-OSS hỗ trợ Local Tool Calling trong lượt planner riêng. Groq công bố GPT-OSS và Qwen hỗ trợ strict JSON, tách khỏi streaming và tool use. Qwen hiện có trạng thái Preview, tối đa 3 ảnh và 2.048 input token/ảnh theo docs. Whisper Large V3 nhận multipart WAV và hỗ trợ tiếng Việt; giới hạn provider công bố 25 MB trên Free Plan và tối thiểu tính phí 10 giây/lượt. Lượt v2 kiểm trực tiếp khả năng gọi ba model và các contract trong bảng. [GPT-OSS](https://console.groq.com/docs/model/openai/gpt-oss-120b) · [Structured Outputs](https://console.groq.com/docs/structured-outputs) · [Qwen](https://console.groq.com/docs/model/qwen/qwen3.8-27b) · [Vision](https://console.groq.com/docs/vision) · [Speech to Text](https://console.groq.com/docs/speech-to-text)

### Ma trận kết quả

Trong bảng, GPT là `openai/gpt-oss-120b`, Qwen là `qwen/qwen3.8-27b`, Whisper là `whisper-large-v3`. Với các ca Cloud `NOT_RUN`, số request bằng 0 và latency/usage chưa có.

| Case | Model · môi trường | Mong đợi | Thực tế | Latency | Usage / finish reason | Request | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CLOUD_AUTH_MODELS | Models API · Cloud | HTTP 200, đọc ba model IDs | Đủ ba model trong registry (HTTP 200) | 426 ms | — | 1 | PASS |
| CLOUD_INVALID_AUTH | Models API · Cloud | Từ chối khóa giả | Khóa giả bị từ chối (HTTP 401) | 230 ms | — | 1 | PASS |
| GPT_PLAN | GPT · Cloud | Nhận system prompt/ngữ cảnh và trả một search_rooms | Chọn search_rooms, arguments hợp lệ (HTTP 200) | 706 ms | 177/35/212 token · tool_calls | 1 | PASS |
| GPT_TOOL_RESULT | GPT · Cloud | Nhận kết quả tool và dùng đúng bằng chứng fixture | Dùng bằng chứng bàn làm việc từ tool fixture (HTTP 200) | 600 ms | 260/100/360 token · stop | 1 | PASS |
| GPT_STRICT_FINAL | GPT · Cloud | Strict text_final, room ID/evidenceRef đúng phạm vi | ANSWER hợp lệ theo schema và phạm vi fixture (HTTP 200) | 627 ms | 684/207/891 token · stop | 1 | PASS |
| QWEN_GATE_ROOM | Qwen · Cloud | Phân loại ảnh tham chiếu phòng bằng yêu cầu tiếng Việt | ROOM_INTERIOR, FIND_SIMILAR_ROOM (HTTP 200) | 1.043 ms | 809/159/968 token · stop | 1 | PASS |
| QWEN_EXTRACT | Qwen · Cloud | Trích xuất thuộc tính allowlist và evidenceRef | Đúng schema nhưng không đạt điều kiện thuộc tính/evidenceRef (HTTP 200) | 815 ms | 820/37/857 token · stop | 1 | FAIL |
| QWEN_GATE_OOS | Qwen · Cloud | Phân loại ảnh vật thể ngoài miền | Đúng schema nhưng ảnh ba quả cam không được phân loại OUT_OF_DOMAIN (HTTP 200) | 859 ms | 809/60/869 token · stop | 1 | FAIL |
| QWEN_CATALOG_QA | Qwen · Cloud | Xác nhận bàn làm việc từ ảnh catalog | Đúng schema nhưng không xác nhận desk VISIBLE với đúng evidenceRef (HTTP 200) | 744 ms | 823/30/853 token · stop | 1 | FAIL |
| WHISPER_VI_1 | Whisper · Cloud | Phiên âm đúng địa điểm và số khách | Đúng số khách, không khớp Đà Lạt theo bộ chấm smoke (HTTP 200) | 926 ms | 2,583 s WAV, API 2,583 s | 1 | FAIL |
| WHISPER_VI_2 | Whisper · Cloud | Phiên âm đúng ngày và yêu cầu phòng | Đúng yêu cầu bàn làm việc, không khớp ngày theo bộ chấm smoke (HTTP 200) | 1.020 ms | 4,156 s WAV, API 4,156 s | 1 | FAIL |
| WHISPER_BAD_FORMAT | Whisper · Cloud | HTTP 400 với WAV hỏng 5 byte | WAV hỏng bị từ chối (HTTP 400) | 108 ms | — | 1 | PASS |
| Config và opt-in | Local | Tách file secret, yêu cầu opt-in Cloud | Đã xóa biến kế thừa và nạp trực tiếp từ file local. Fixture mặc định giữ inference tắt. | — | — | 0 | PASS |
| Canonical schema và lỗi output | GPT/Qwen · Fixture | Schema examples, thiếu field, UUID sai, trường thừa và write action bị loại | Đạt, kiểm bằng JSON Schema Draft 2020-12 và format checker | — | — | 0 | PASS |
| Tool arguments và quyền | GPT · Fixture | Chỉ một tool đọc, khớp ID, từ chối tham số dư và tool ghi | Đạt, chỉ dùng fixture in-memory | — | — | 0 | PASS |
| 429 và Retry-After | GPT SDK · Fixture | Tôn trọng 2 giây theo clock giả, tối đa retry một lần nếu còn deadline | Một retry thành công. Chặn retry khi thiếu thời gian | — | — | 0 | PASS |
| 503, 401, invalid schema | GPT SDK · Fixture | 503 dừng ở 2 lượt, 401 và schema lỗi dừng ở 1 | Fallback DEGRADED theo từng lỗi | — | — | 0 | PASS |
| Timeout | GPT SDK · Fixture | SDK phát timeout, retry lệ thuộc deadline | Test timeout 15 ms, đủ deadline mới cho retry | — | — | 0 | PASS |
| Kill switch và deadline | SDK · Fixture | Khi tắt hoặc thiếu thời gian thì không dispatch | 0 lượt gọi mô phỏng | — | — | 0 | PASS |
| Image/audio payload | Qwen/Whisper · Fixture | Từ chối JPEG quá 2 MiB sau normalize, WAV hỏng, quá 10 MiB hoặc trên 30 giây | Đạt tại local guards | — | — | 0 | PASS |

Fixture suite **7/7**, adapter regression **3/3**, Firebase Auth Emulator **1/1**, `pnpm build` và `pnpm check:mobile` qua. Firebase Cloud giữ kết quả 15/15 của spike trước. Audio do eSpeak NG tổng hợp từ hai câu giả lập. Ảnh Cloud được đọc từ [Asset Provenance](../packages/design-tokens/Asset_Provenance.csv), normalize về JPEG ≤2 MiB và ≤1536 px cạnh dài trước khi gửi. Source spike và regression ở `5c97f21`, cập nhật deadline/latency ở `3795453`. Chất lượng AI và transcript trên dữ liệu thật chưa nghiệm thu.

### Đối chiếu quota và đề xuất review

Giới hạn Console do anh cung cấp và khớp bảng Free công khai. GPT/Qwen 10 RPM, 100 RPD, 8.000 TPM, 200.000 TPD mỗi model. Whisper 10 RPM, 100 RPD, 1.800 giây/giờ, 7.200 giây/ngày. Lượt v2 đo được header và usage bên dưới. Giữ quota RPM, TPD và audio theo Console trong báo cáo. Giới hạn Organization và Project cần được đáp ứng đồng thời. [Groq rate limits](https://console.groq.com/docs/rate-limits)

- **Headers đo trực tiếp** · Provider trả 100 cho giới hạn request/ngày và 7999 cho giới hạn token/phút ở các phản hồi có header tương ứng. Remaining requests giảm liên tục khi chuyển từ GPT sang Qwen, nên không dùng giả định hai model có túi quota độc lập cho spike này. Không có HTTP 429 hoặc Retry-After ngoài fixture.
- **Usage đo trực tiếp** · GPT 1.121 input và 342 completion token qua 3 lượt. Qwen 3.261 input và 286 completion token qua 4 lượt. Hai WAV hợp lệ dài tổng 6,739 s. Latency lớn nhất theo model lần lượt 706, 1.043 và 1.020 ms. Không dùng bộ smoke nhỏ để ngoại suy chất lượng hay hóa đơn.

- **GPT** · 5 text turn/phút × 3 call = 15 RPM. Trần 10.000 input + 2.560 completion/turn = 12.560 token, có thể vượt 8.000 TPM ngay trong một workflow dài. 30 turn/ngày ở trần là 376.800 token so với 200.000 TPD.
- **Qwen** · 2 ảnh/phút × 2 call = 4 RPM. Với một ảnh/call, 2.048 token ảnh + 1.000 text và tối đa 256 + 768 completion cho hai bước, hai workflow tối đa khoảng 14.240 token/phút. Mức tham chiếu 30 turn ảnh/ngày là 213.600 token.
- **Whisper** · 10 request/phút × 30 giây = 300 giây audio/phút. Sáu phút ở trần đã chạm 1.800 giây/giờ. RPD và audio duration có cửa sổ riêng. Concurrency của ứng dụng là 2/project và 1/session; spike dùng 1 request đang chạy và deadline 15 s/call, 35 s/turn text, 60 s/workflow ảnh.
- **Delta cần review từ usage thực** · Giữ contract và profile hiện tại. Xem xét thêm admission dùng chung theo provider, project và model, reserve RPM/RPD cùng token hoặc audio duration trước dispatch. Ví dụ ở trần GPT, tối đa 3 workflow đầy đủ/phút theo RPM và khoảng 15/ngày theo TPD, nhưng TPM vẫn cần kiểm dựa trên từng lượt gọi. Nếu không đủ budget, dùng degraded/form theo đặc tả. Usage của bộ fixture hiện hành chưa đủ để chốt throughput production.

### Kết luận kỹ thuật theo kết quả Cloud

- **Qwen** · Cả bốn lượt HTTP 200 và qua backend schema validator. Ba ca rớt ở đối chiếu nghiệp vụ. Đã xem lại ảnh fixture nguồn. REF-OOS là ba quả cam, IMG-A-01 thấy bàn và ghế cạnh cửa sổ, REF-01 thể hiện cửa sổ lớn và đồ gỗ. Evidence chỉ giữ mã kiểm, nên chưa biết trường cụ thể nào gây mismatch ở extract/catalog. Ca ngoài miền là blocker cho việc bật image gate với người dùng. Delta để review là chấm theo từng trường trên tập ảnh có nhãn, báo riêng schema và semantic, và ghim evidenceRef phía backend nếu thay đổi đó được duyệt.
- **Whisper** · Hai WAV hợp lệ thực sự được phiên âm qua multipart. Bộ chấm khớp 2/4 dữ kiện. Audio tổng hợp ngắn và bộ chấm chuỗi không đủ để quy lỗi riêng cho nhà cung cấp. Delta để review là thêm nhiều mẫu tiếng Việt có nhãn, giữ transcript riêng tư, và ghi điểm tách cho địa điểm, ngày, số khách và yêu cầu phòng.
- V2 dùng hết số request của plan và giữ nguyên các kết quả FAIL. Retest độc lập được ghi ở mục bên dưới.

### Chạy lại Cloud smoke

Từ root repo, chạy suite models trước. Chỉ tiếp tục text, vision và audio khi Models API thật trả HTTP 200. Hủy bước tiếp theo nếu lệnh trả lỗi auth hoặc HTTP 429. CLI ghi latency, finish reason, usage, audio duration và rate-limit headers được chọn.

```powershell
$lab = Join-Path $env:TEMP 'ie307-sl00-groq-audio'
py -m pip install --disable-pip-version-check --no-deps --target $lab 'espeakng-loader==0.2.4'
py scripts/generate-sl00-groq-audio.py (Join-Path $lab 'wav') --loader-dir $lab
$groqSecret = 'D:/DevSecrets/TraVi/groq-dev.env'
$env:GROQ_API_KEY = $null
node apps/api/sl00.groq-cloud.mjs --cloud --suite models --secret-file $groqSecret
if ($LASTEXITCODE) { throw 'Groq models suite failed' }
foreach ($suite in @('text', 'vision', 'audio')) {
  node apps/api/sl00.groq-cloud.mjs --cloud --suite $suite --secret-file $groqSecret --audio-dir (Join-Path $lab 'wav')
  if ($LASTEXITCODE) { throw ('Review the Groq result for ' + $suite) }
}
node --test apps/api/sl00.groq-cloud.test.mjs
```

Bộ validator CLI dùng `jsonschema` đã có ở môi trường xác minh package. eSpeak loader cài tách trong thư mục tạm để tạo hai WAV tổng hợp, không tham gia app/dependency lock. Giữ dữ liệu test ở local. [eSpeak NG loader](https://pypi.org/project/espeakng-loader/)

**GATE 0 OPEN. SL01 NOT_STARTED.**

## Cloudflare R2 Integration Spike

Bucket dev `travi-media-dev`. Probe chỉ dùng PNG giả lập `IMG-A-01.png` đã có provenance và access key từ file local bên ngoài repo. Một object dưới prefix ngẫu nhiên riêng của lượt chạy. Không gửi WAV hoặc dữ liệu người dùng. HTTP unsigned 400 qua S3 API trên cùng origin/path mà signed GET trả 200. Một lần kiểm trên S3 endpoint chưa xác minh cấu hình public domain riêng bên Dashboard. Spike không gọi API quản trị hoặc sửa cấu hình bucket. [R2 S3 SDK](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/) · [Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) · [Asset provenance](../packages/design-tokens/Asset_Provenance.csv)

| Case | Kết quả quan sát | HTTP | Latency ms | Trạng thái |
| --- | --- | ---: | ---: | --- |
| R2_CONFIG | HTTPS đúng endpoint account, S3 SDK region auto, đọc file local | — | — | PASS |
| R2_PUT | Tạo đúng một PNG fixture bằng ghi có điều kiện | 200 | 1984 | PASS |
| R2_HEAD | Độ dài, MIME image/png và metadata run/hash khớp | 200 | 404 | PASS |
| R2_GET | Đọc xác thực, SHA-256 khớp | 200 | 933 | PASS |
| R2_PRESIGNED_GET | Đọc URL ký 60 giây, MIME và SHA-256 khớp | 200 | 717 | PASS |
| R2_ANONYMOUS_DENIED | Bỏ toàn bộ chữ ký trên đúng S3 origin/path, endpoint từ chối | 400 | 210 | PASS |
| R2_MISSING | GET xác thực key chưa từng tạo trả 404 | 404 | 81 | PASS |
| R2_DELETE | Đối chiếu ownership metadata rồi xóa đúng key | 204 | 157 | PASS |
| R2_CLEANUP | GET xác thực key đã xóa trả 404 | 404 | 81 | PASS |

**9/9 PASS.** Tổng 7 S3 request ký và 2 direct GET. Signed URL chỉ tạo trong bộ nhớ. Xóa theo ownership metadata và xác nhận object không còn. Source `e314a32`. [Evidence đã lọc](evidence/sl00-r2-integration-spike.json) · [Probe R2](../apps/api/sl00.r2-spike.mjs)

```powershell
node apps/api/sl00.r2-spike.mjs --cloud --secret-file 'D:/DevSecrets/TraVi/r2-dev.env'
```

## Groq Cloud Diagnostic Retest

Groq Cloud diagnostic **7 PASS / 10 FAIL / 0 BLOCKED / 0 NOT_RUN**. Transport 17/17, schema 17/17. Qwen 4/9, Whisper 3/8, trong đó 3/6 mẫu người thật qua bộ chấm theo câu tham chiếu. Qwen 4/9, Whisper 3/8, người thật 3/6.

Preflight xác minh 6 WAV gốc PCM 16-bit mono 48 kHz, duration 4,352–7,765 s. Bản gửi được resample về PCM 16-bit mono 16 kHz. Hash gốc kiểm lại nguyên vẹn. Hai WAV tổng hợp 22,05 kHz replay byte-for-byte theo SHA-256 v2. Tên file và câu tham chiếu đối chiếu theo plan; chưa nghe độc lập nội dung bản thu người thật. Pass của Whisper là dữ kiện được thấy trong transcript theo scorer fixture, không phải kết quả intent/slot extraction hoặc WER. Điểm dữ kiện người thật 12/16.

| Case | Kết quả | Transport / Schema / Semantic | HTTP | Latency ms | Input / Output / Total / Reasoning token hoặc audio | RPD / TPM còn lại | Lượt |
| --- | --- | --- | ---: | ---: | --- | --- | ---: |
| QWEN_GATE_OOS_A | FAIL | PASS / PASS / FAIL | 200 | 713 | 809/32/841/— | 93 / 5683 | 1 |
| QWEN_GATE_OOS_B | PASS | PASS / PASS / PASS | 200 | 734 | 860/29/889/— | 92 / 5603 | 1 |
| QWEN_EXTRACT_A | FAIL | PASS / PASS / FAIL | 200 | 1.073 | 820/114/934/— | 91 / 5867 | 1 |
| QWEN_EXTRACT_B | FAIL | PASS / PASS / FAIL | 200 | 852 | 858/79/937/— | 90 / 5747 | 1 |
| QWEN_CATALOG_QA_A | FAIL | PASS / PASS / FAIL | 200 | 622 | 823/31/854/— | 89 / 5656 | 1 |
| QWEN_CATALOG_QA_B | PASS | PASS / PASS / PASS | 200 | 818 | 848/28/876/— | 88 / 5757 | 1 |
| QWEN_CONTROL_ROOM | PASS | PASS / PASS / PASS | 200 | 1.186 | 860/133/993/— | 87 / 5828 | 1 |
| QWEN_CONTROL_BLUR | FAIL | PASS / PASS / FAIL | 200 | 624 | 860/33/893/— | 86 / 5726 | 1 |
| QWEN_CONTROL_UNKNOWN | PASS | PASS / PASS / PASS | 200 | 677 | 826/31/857/— | 85 / 5864 | 1 |
| WHISPER_REPLAY_01 | FAIL | PASS / PASS / FAIL | 200 | 346 | 2,583 s | 84 / — | 1 |
| WHISPER_REPLAY_02 | FAIL | PASS / PASS / FAIL | 200 | 476 | 4,156 s | 83 / — | 1 |
| WHISPER_HUMAN_01 | PASS | PASS / PASS / PASS | 200 | 453 | 4,352 s | 82 / — | 1 |
| WHISPER_HUMAN_02 | FAIL | PASS / PASS / FAIL | 200 | 472 | 6,997 s | 81 / — | 1 |
| WHISPER_HUMAN_03 | FAIL | PASS / PASS / FAIL | 200 | 489 | 7,253 s | 80 / — | 1 |
| WHISPER_HUMAN_04 | PASS | PASS / PASS / PASS | 200 | 356 | 6,741 s | 79 / — | 1 |
| WHISPER_HUMAN_05 | PASS | PASS / PASS / PASS | 200 | 382 | 7,765 s | 78 / — | 1 |
| WHISPER_HUMAN_06 | FAIL | PASS / PASS / FAIL | 200 | 481 | 7,424 s | 77 / — | 1 |

**Usage và latency.** 17 request, 9 Qwen + 8 Whisper, 0 Models và 0 GPT. Qwen dùng 7.564 input + 510 output = 8.074 token. Không có breakdown reasoning token được trả. Whisper gửi 47,271 s theo WAV, API báo 47,271 s. Latency Qwen 622–1.186 ms, Whisper 346–489 ms. Headers quan sát 100 RPD và 7999 TPM, không ngoại suy RPM, TPD hay audio quota từ headers. Không retry. [Groq rate limits](https://console.groq.com/docs/rate-limits)

`Transport` là HTTP/SDK, `Schema` với Qwen là JSON Schema canonical, với Whisper là shape của response `verbose_json`, `Semantic` là tiêu chí fixture riêng. Giữ kết quả v2. Auth metadata 0 (NOT_RUN, dùng context v2). Không giữ transcript thô, raw WAV, data URL hay reasoning text.

Regression tại source `e314a32`: diagnostic + Groq fixture 10/10, adapters 3/3, Firebase Auth Emulator 1/1; `pnpm build` và `pnpm check:mobile` PASS. Kiểm R2 CLI thiếu opt-in dừng local với 0 request. [Phân tích và đề xuất](SL00_Groq_Capability_Diagnostic.md#retest-cloud-đã-thực-hiện-từ-2697ebd) · [Evidence retest](evidence/sl00-groq-diagnostic-retest.json)

## Groq Offline Hardening

Đã thêm quality gate nội bộ, evidence binding cuối workflow, scorer tiếng Việt và Prompt B freeze trong harness SL00. Giữ nguyên Groq Cloud v2, retest và R2 lịch sử. Không gọi Cloud trong vòng offline. [Ma trận acceptance và regression](SL00_Groq_Offline_Hardening.md) · [Kế hoạch Cloud mới cần duyệt](SL00_Groq_Test_Plan.md#cloud-sau-offline-hardening--chờ-duyệt).

## Android Development Build · Runtime hiện hành

APK Cloud `026115f` x86_64 chạy được màn SL00 trên `Travi_Android` API 36 với JS source `807638a` và bản sửa media `27c2c40`. Đã kiểm riêng lớp APK/cài/Dev Launcher/màn SL00 và probe. Firebase Anonymous và Email/Password native qua verifier, force refresh được xác minh, tạo và xóa 2/2 tài khoản test. Picker, camera giả lập, SecureStore và lỗi kết nối có bằng chứng runtime. Các bảng Cloud trước đây ghi lịch sử của từng lượt build. Theo dõi kết quả từng ca, xác nhận âm thanh và thông báo ở [báo cáo AN-01–AN-14](SL00_Android_Runtime.md) và [evidence runtime](evidence/sl00-android-runtime.json).

**Chốt AVD:** AN-01–AN-14 PASS sau khi chủ dự án xác nhận ghi/phát audio rõ, nghe và dừng TTS, cùng thông báo local hiển thị. Giữ các lỗi âm thanh ban đầu trong báo cáo. GATE 0 vẫn OPEN. [Kết quả Android runtime](SL00_Android_Runtime.md).

## Expo Remote Push · SL00 hiện hành

APK Cloud cùng bản Android đã ký có Expo Firebase Messaging và sender đúng. Expo project `@johndanny/ie307-compatibility` đã link owner. Metadata đọc Expo xác nhận FCM V1 còn trống và Enhanced push security đang tắt. Probe Android, verifier, sender/receipt và 12/12 fixture đã kiểm offline. Không có Expo token live, ticket, receipt hoặc quan sát giao nhận remote. [Ma trận PN-01–17](SL00_Expo_Remote_Push.md) · [Evidence](evidence/sl00-expo-push.json).

**B04.8 v1.1 đã kiểm Android AVD.** Expo canonical `@johndanny/travi-mobile` và FCM V1 cùng sender Firebase đã đối chiếu. Expo ticket và provider receipt đều đạt 3/3; AVD quan sát đúng ba event foreground, background tap và cold start. 17/17 PN PASS trong phạm vi đã nêu. Device vật lý/iOS native/CI giữ trạng thái riêng. [Báo cáo v1.1](SL00_Expo_Remote_Push.md).

## B05 · iOS và GitHub Actions

Local Windows đã kiểm frozen install, build/typecheck, fixture regressions và iOS JS export. Đã khởi tạo main. Linux lượt 1 FAIL TS2305 trước prisma generate. macOS lượt đầu SKIPPED. Trên a5c52cc, Linux 23/23 PASS. iOS Debug Simulator build và install PASS, runtime FAIL do timeout báo cáo first. Firebase native iOS chưa xác minh. [Báo cáo B05](SL00_iOS_CI.md).

B05 final 735f53f · Linux 23/23 PASS. Simulator build/install PASS. First report timeout after launch acceptance, process absent on both samples. [Evidence](evidence/b05-50757465868/summary.json).
