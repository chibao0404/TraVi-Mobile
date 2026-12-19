# SL00 · Expo Remote Push Notification

**GATE 0 OPEN · SL01 NOT_STARTED.** Đã chạy probe offline, kiểm Development Build trên AVD và xác minh Expo project. **17/17 acceptance criteria PASS trong phạm vi Android AVD và fixture.** Cả ba lần gửi có ticket HTTP 200, receipt PROVIDER_ACCEPTED và quan sát đúng event trên AVD. IAM role đã đối chiếu từ ảnh của chủ dự án. Android vật lý, iOS native và CI không có kết quả mới.

## B04.8 resume v1.1

Chủ dự án đã xác nhận hoàn tất setup. Recovery `68960c1`; worktree lúc nhận có owner diff tại `apps/mobile/app.json`. Root app.json đã vắng. Resolved config trước/sau khớp bốn quyền Android và router plugin. Raw diff chỉ đổi Expo slug và UUID. Nguồn live đã chuẩn hóa ở `a8c2a68`.

Expo metadata của project canonical xác nhận FCM V1 đã gán đúng package/Firebase project/tài khoản dịch vụ. Enhanced Push Security đang DISABLED ở project và owner account khi đọc. Expo bearer thử ở chế độ standard không sử dụng phiên EAS CLI. FCM V1 API Enabled theo xác nhận chủ dự án. Ảnh IAM do anh cung cấp xác nhận Firebase Cloud Messaging API Admin cho đúng principal; metadata Expo xác nhận Free Plan.

Probe Android đã thấy UUID canonical sau khi mở lại Metro project từ Dev Launcher. Verifier loopback 8091 và journal riêng đã được đóng sau receipt cuối. Đã thử quyền OS denied, màn báo chưa cấp quyền và chưa gọi SDK đăng ký. Anh đã cấp lại quyền, đăng ký SDK và xác nhận fingerprint trên AVD trước L1.

## WP0 · Cấu hình và target

| Mục | Kết quả hiện hành |
| --- | --- |
| Checkout | Recovery v1.1 tại `68960c1`. Mobile probe `cf0bf26`, sender/verifier `a95a361`, cleanup/admission `543fd0d`, source/code/config kiểm live `a8c2a68`. Node 24.18.0, pnpm 11.25.0, Java 21.0.10, ADB 37.0.1 và EAS CLI 28.5.0. |
| Expo | Expo SDK 57.0.34, expo-notifications 57.0.26, expo-constants 57.0.25. Chủ dự án link canonical `@johndanny/travi-mobile` theo v1.1. EAS CLI project info và Metro manifest khớp UUID `e2fce4f4-5631-4f26-b287-7805075cbe9b`. |
| APK | Cloud Development Client 0.0.1 (1), native source `026115f`, x86_64, target API 36, v2 verified. SHA-256 `ac7cee701cace2ce5fbbca9133c24973f53f974888c931100b603bf849d21c4b`. Đọc trực tiếp resources xác nhận project `travi-mobile-24db8` và sender `405589337206`. Android package và iOS bundle `com.travi.ie307`. Expo Firebase Messaging service và POST_NOTIFICATIONS có trong bản đã cài. |
| AVD | Travi_Android, `emulator-5554`, `sdk_gphone64_x86_64`, Android 16/API 36. GMS 26.45.31 có tiến trình, Android network VALIDATED. Metro 8081 chạy và đã reverse. Ổ C còn khoảng 7,83 GB lúc resume v1.1. |
| FCM và bảo mật | Metadata Expo kiểm chỉ đọc trả đúng 1 Android credential record, đã gán FCM V1 đúng Firebase và dedicated account. Enhanced Push Security tắt ở project và account. API v1 Enabled theo owner. Ảnh Google Cloud IAM xác minh role Firebase Cloud Messaging API Admin (`roles/firebasecloudmessaging.admin`) cho đúng principal. |
| Phạm vi build | Repo giữ owner, cập nhật slug và `extra.eas.projectId`. Các quyền Android/router do CLI ghi trùng với giá trị sau resolve của plugins, nên raw config giữ diff linkage tối thiểu. ABI, native stack, lockfile và profile giữ nguyên. |

## WP1–WP3 · Probe và quy trình live

Màn **SL00 · Remote push Android** chỉ hiện trong dev Android. Tạo channel `sl00-push` khi bấm **Bật quyền remote push**, kiểm OS permission, yêu cầu UUID hợp lệ, Firebase ADC/backend đã kiểm và mã ghép cặp local. Capture trước linkage cho thấy màn mở, đọc được quyền đang granted và **Đăng ký Expo token** bị chặn bởi thiếu UUID. Không phát sinh Firebase user, FCM token, Expo token hay state live ở bước này.

Thành phần backend là tiến trình loopback riêng trên 8091. Verifier kiểm ID token của đúng Firebase project và provider anonymous. Một UID duy nhất được ghép với mã local, token nằm trong RAM và UI chỉ hiện fingerprint. Chủ dự án xác nhận target trong app. Terminal mới mở lệnh gửi của probe, với scenario và fingerprint hợp lệ. Không có lệnh gửi qua HTTP endpoint. Sender tạo payload generic, một người nhận, UUID fixture, TTL 300 giây và cap 1.024 byte. Listener kiểm marker, UUID, owner và pha event; dọn listener khi kết thúc phiên. Cold tap đọc response sau khi khôi phục phiên. Bằng chứng live từng nhánh ở bảng WP3 bên dưới.

| Cap ngoài fixture | Đã dùng | Giới hạn |
| --- | --- | --- |
| SDK registration chủ động | 1 | 3 |
| Expo send | 3 | 3 |
| Expo getReceipts | 3 | 6, tối đa 2 cho mỗi ticket |
| Send retry | 0 | 0 |
| Groq | 0 | 0 |

### Tham chiếu thiết lập đã dùng

1. Mở [Android Credentials của project](https://expo.dev/accounts/johndanny/projects/travi-mobile/credentials). Chọn Android, `com.travi.ie307`, **Service credentials → FCM V1 service account key**. Xác minh credential thuộc đúng project/sender hiện hành. Nếu trống, chủ dự án duyệt một service account riêng cho FCM và upload JSON trực tiếp vào Expo sau khi kiểm đúng quyền. Giữ JSON ngoài repo. [Expo FCM V1](https://docs.expo.dev/push-notifications/fcm-credentials/)
   Trên dashboard của project mới, wizard **Add application identifier** yêu cầu keystore. Dùng menu FCM riêng từ `apps/mobile`: `npx eas-cli@28.5.0 credentials -p android` → **development → Google Service Account → Manage your Google Service Account Key for Push Notifications (FCM V1) → Set up a Google Service Account Key for Push Notifications (FCM V1)**. Menu này gán credential cho application identifier và không chạy EAS Build.
2. Trong [Firebase Cloud Messaging settings](https://console.firebase.google.com/project/travi-mobile-24db8/settings/cloudmessaging), kiểm API v1. Xác nhận trạng thái Enhanced push security của Expo. Nếu bật, cấu hình access token đúng quyền vào môi trường **backend local**. [Expo push security](https://docs.expo.dev/push-notifications/sending-notifications/#additional-security)
3. Sau khi xác minh credential và xác nhận target, reload Development Build để nhận manifest mới. Nếu lệnh reload/Metro bị policy chặn, vào Dev Menu → Go home, rồi chọn lại URL Metro. Thao tác Reload đơn lẻ vẫn giữ manifest cũ trong lần kiểm này. Không cần EAS cloud build cho APK đang khớp.

### Runbook tham chiếu

Run ID v1.1 đã đóng và không được dùng lại để gửi. Các lệnh dưới đây là tham chiếu cho lượt thử riêng khi được duyệt. Từ root repo, dùng PowerShell 7. ADC vẫn dùng file Firebase Admin local đã duyệt. Mã ghép cặp do operator giữ cục bộ và nhập trực tiếp vào app, tối thiểu 16 ký tự A–Z, a–z, 0–9, dấu gạch hoặc underscore. Với Enhanced security dùng `enhanced` và nạp `EXPO_ACCESS_TOKEN` qua secret store local. Với chế độ thường dùng `standard`.

```powershell
adb -s emulator-5554 reverse tcp:8091 tcp:8091
$cfg = Get-Content apps/mobile/app.json -Raw | ConvertFrom-Json
$env:SL00_PUSH_PROJECT_ID = $cfg.expo.extra.eas.projectId
$env:FIREBASE_AUTH_MODE = 'cloud'
$env:FIREBASE_AUTH_EMULATOR_HOST = $null
$env:FIREBASE_PROJECT_ID = 'travi-mobile-24db8'
$env:GOOGLE_APPLICATION_CREDENTIALS = Read-Host 'Duong dan ADC local'
$env:SL00_PUSH_SECURITY = Read-Host 'Security da xac minh (standard / enhanced)'
$env:SL00_PUSH_PAIR_CODE = Read-Host 'Ma ghep cap local' -MaskInput
$env:SL00_PUSH_FCM_VERIFIED = 'yes'
node apps/api/dist/sl00-push-server.js start sl00-expo-push-android-avd-v1
```

Bấm **Kiểm quyền remote push**, thử từ chối và xác nhận không đăng ký, rồi cấp lại qua **Bật quyền remote push** hoặc **Mở Cài đặt quyền remote push**. Nhập mã ghép cặp, bấm **Đăng ký Expo token**, đối chiếu UUID/package và bấm **Xác nhận installation cho tối đa 3 thông báo fixture**. Kiểm fingerprint trên app và lệnh `status` ở terminal.

| Ca | Điều kiện trước `send CASE FINGERPRINT` | Bằng chứng cần ghi |
| --- | --- | --- |
| L1 foreground | MainActivity ở foreground, listener đã xác thực | Ticket, event ID khớp, UI nhận một lần và không có banner/local duplicate. |
| L2 background | Bấm Home, xác minh app/task còn | Tray có nội dung generic, tap đúng event; ghi timestamp. |
| L3 cold | Hệ điều hành không còn task **và** process. Đối chiếu `adb shell pidof com.travi.ie307` và `dumpsys activity activities`. Không dùng force-stop hoặc chấp nhận swipe Recents khi PID còn. | Tap mở process mới, initial response khớp event sau khi xác thực. |

Nếu L1 thiếu observation, ticket có lỗi, outcome UNKNOWN hoặc target sai, dừng send. Ghi checkpoint sau từng dispatch/observation/receipt. Dùng `receipt CASE` đến hạn 15 phút, lần hai từ phút 30 nếu outcome còn cho phép, trước 24 giờ. Ticket accepted, provider accepted và device observed là ba mốc riêng. Nếu gián đoạn, chạy `resume-receipts` với cùng run ID, tránh send lặp. File private nằm trong `%LOCALAPPDATA%/IE307/SL00Push/`. Terminal `status` chỉ hiện fingerprint, enum và timestamps. Sau cleanup trong app và xong receipt, terminal `close` xóa state private, giữ bản đã lọc. Trường hợp chưa dọn được, ghi blocker và giữ state phục hồi đúng scope. [Expo về ticket và receipt](https://docs.expo.dev/push-notifications/sending-notifications/)

### WP3 · Kết quả live trên emulator-5554

| Ca | UTC gửi | Ticket fingerprint | Expo HTTP / latency | Quan sát Android | Receipt |
| --- | --- | --- | --- | --- | --- |
| L1 | 2026-12-19T17:14:40.180Z | `52284f589d6f492c` | 200 / 541 ms | Listener foreground nhận đúng event. Khay không có banner fixture trùng. | PROVIDER_ACCEPTED · HTTP 200 / 399 ms · 2026-12-19T17:29:48.346Z (2026-12-20T00:29:48.346+07:00) |
| L2 | 2026-12-19T17:15:14.632Z | `b77566e53d24ad6c` | 200 / 391 ms | Task và PID còn ở nền. Khay có nội dung generic, tap về app và event khớp. | PROVIDER_ACCEPTED · HTTP 200 / 334 ms · 2026-12-19T17:30:21.791Z (2026-12-20T00:30:21.791+07:00) |
| L3 | 2026-12-19T17:16:17.306Z | `b3e21d8fd172973d` | 200 / 379 ms | Trước send không có PID hay task, stopped=false. Tap khởi động PID 14487, event khớp qua initial response sau auth hydration. | PROVIDER_ACCEPTED · HTTP 200 / 352 ms · 2026-12-19T17:31:27.750Z (2026-12-20T00:31:27.750+07:00) |

Cả ba ca dùng cùng fingerprint `0bcce1f1a5f2dc71`, đăng ký qua Firebase anonymous đã xác minh đúng project và có consent trên màn probe. Timestamp VN là UTC+07. Trạng thái thiết bị lấy từ ADB activity/process, Android notification shade và event journal. Đã xóa tài khoản thử qua native SDK, token trong verifier, listener, response và thông báo fixture. Lệnh close đóng verifier, xóa journal chứa ticket và chỉ giữ summary đã lọc. Đã tháo reverse 8091 của probe.

## WP4 · Acceptance hiện hành

| ID | Mode | Trạng thái | Actual |
| --- | --- | --- | --- |
| PN-01 | INSPECTION | PASS | Source, lock, signed APK, sender, JS diagnostic trên dev client, GMS, ABI và kết nối kiểm trực tiếp. |
| PN-02 | INSPECTION | PASS | Expo canonical owner/UUID, Android package, Firebase sender, FCM V1 credential metadata và Enhanced Push Security đã đối chiếu. Ảnh Google Cloud IAM xác nhận đúng service account và role Firebase Cloud Messaging API Admin. L1 đến L3 được Expo chấp nhận với auth standard, không bearer. |
| PN-03 | LIVE/native | PASS | Đã kiểm revoked khiến app từ chối đăng ký. Anh cấp lại quyền, channel sl00-push tồn tại trước đăng ký và chỉ một registration được phép vào SDK. |
| PN-04 | LIVE | PASS | Một Expo registration trên canonical UUID, backend kiểm Firebase UID/project/provider, ứng dụng hiển thị fingerprint và anh xác nhận installation. |
| PN-05 | FIXTURE | PASS | Thiếu/sai project ID, sai token, lỗi mạng và hạn permit có kiểm. AVD đã hiện lỗi thiếu Expo ID trước linkage. |
| PN-06 | FIXTURE | PASS | Sender backend-only, một recipient, generic payload, cap bytes. Loopback từ chối UID/mã ghép cặp sai, không có route send. |
| PN-07 | LIVE | PASS | L1–L3 HTTP 200, ticket accepted và ticket fingerprint khớp journal. Quan sát Android được ghi riêng. |
| PN-08 | LIVE | PASS | Ba receipt trùng ticket, Expo HTTP 200 PROVIDER_ACCEPTED ngay lần tra đầu. Thiết bị được kiểm riêng ở PN-09–11. |
| PN-09 | LIVE | PASS | L1 listener nhận đúng event khi MainActivity foreground, không có bản fixture trùng trong khay. |
| PN-10 | LIVE | PASS | L2 khay có nội dung generic và warm tap về đúng event. |
| PN-11 | LIVE | PASS | L3 không còn task/PID, stopped=false trước send. Tap mở tiến trình mới và đối chiếu initial response. |
| PN-12 | FIXTURE | PASS | Item error HTTP 200, invalid token, credential và payload rejection có đối chứng, không retry. |
| PN-13 | FIXTURE | PASS | 429/Retry-After, 5xx, timeout, malformed, pending receipt, cap và resume; không blind resend. |
| PN-14 | FIXTURE | PASS | Concurrent/duplicate chỉ một attempt, zombie fingerprint và sai owner không tác động target mới, sai marker/UUID không xử lý. |
| PN-15 | INSPECTION/native | PASS | App đã dọn tài khoản test, phiên token/listener và thông báo. Mã ghép local đã xóa; Journal chứa ticket đã xóa sau khi tra xong. Flag production vẫn false. |
| PN-16 | REGRESSION | PASS | Build API/worker, mobile typecheck, suite 18/18, kế thừa Auth Emulator 1/1 cho đoạn auth không đổi, dev bundle và scan secret marker; APK hiện hành không đổi. |
| PN-17 | INSPECTION | PASS | Evidence, case/target matrix, cap, owner boundary và checkpoint hiện hành. |

## WP5 · Regression, bằng chứng và delta v1.1

- `pnpm build`, `pnpm check:mobile`, `node --test apps/api/sl00.adapters.test.mjs apps/api/sl00.firebase-native-binding.test.mjs apps/api/sl00.push.test.mjs`. Suite 18/18 gồm 13 Expo fixture, 3 adapter fixture và 2 Firebase native binding mock.
- Firebase CLI cache `emulators:exec --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json "node --test apps/api/sl00.firebase.test.mjs"` PASS 1/1. Giữ tách Firebase Emulator và Cloud. Không chạy lại Auth Cloud/Groq/R2, DB hoặc Android 14 probe đã chốt.
- `expo export --platform android --dev` PASS, scan marker chính của credentials trong bundle và Git diff PASS, gồm kiểm bundle thật có probe. App config owner link không đưa Expo access token hoặc FCM key vào app. [Evidence đã lọc](evidence/sl00-expo-push.json) · [Manifest](Release_Manifest.json) · [Checkpoint](../CHECKPOINT.md).
- Delta đề xuất cho Implementation v1.1: ghi mapping Expo owner/UUID ↔ Firebase sender ↔ Android package, cách phân biệt ticket/receipt/quan sát thiết bị, guard UNKNOWN, quy trình proof warm/cold và cleanup. Live AVD đã có bằng chứng; các delta chờ anh review trước khi cập nhật baseline v1.1. Binding version/lease, inbox, deep link sản phẩm, outbox production thuộc SL01/SL09.
