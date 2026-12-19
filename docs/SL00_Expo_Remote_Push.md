# SL00 · Expo Remote Push Notification

**GATE 0 OPEN · SL01 NOT_STARTED.** Đã chạy probe offline, kiểm Development Build trên AVD và xác minh Expo project. Live Android đang chờ FCM V1, xác nhận API/IAM và installation. Android vật lý, iOS native và CI không có kết quả mới.

## Điểm tạm dừng · WAITING_FOR_OWNER_SETUP

Chủ dự án sẽ hoàn tất Expo/EAS/FCM với trợ lý tư vấn, sau đó xác nhận để Work tiếp tục. Checkout `main` sạch tại `1aca3d7` trước khi ghi điểm dừng. Kết quả fixture, regression và ma trận PN-01–17 bên dưới giữ theo lần kiểm gần nhất.

- Expo project `@johndanny/ie307-compatibility` đã liên kết. Lần đọc gần nhất ghi nhận FCM V1 chưa cấu hình cho `com.travi.ie307`, API v1 và quyền FCM của service account trong `travi-mobile-24db8` chưa xác minh. Enhanced push security ở project và tài khoản đang tắt tại thời điểm đọc.
- Chủ dự án xác minh API v1, chọn hoặc thiết lập service account dành riêng cho FCM theo quyền đã duyệt, gán key FCM V1 cho application identifier Android và báo hoàn tất. Giữ JSON, mật khẩu và access token trong hệ thống cấu hình cục bộ.
- Trong lúc chờ, giữ nguyên project, credentials, IAM và chi phí; ngân sách đã dùng 0 đăng ký, 0 send, 0 receipt, 0 retry và 0 Groq. Chưa có run state hay receipt pending.
- Sau xác nhận rõ của chủ dự án, đối chiếu metadata và quyền, xác nhận installation AVD rồi chạy L1–L3 theo cap trong runbook. GATE 0 OPEN · SL01 NOT_STARTED.

## WP0 · Cấu hình và target

| Mục | Kết quả hiện hành |
| --- | --- |
| Checkout | Recovery main tại `6dc772b`. Mobile probe `cf0bf26`, sender/verifier `a95a361`, cleanup/admission `543fd0d`, Expo linkage `0d636a0` và credential checkpoint `7bf37a4`. Node 24.18.0, pnpm 11.25.0, Java 21.0.10, ADB 37.0.1 và EAS CLI 28.5.0. |
| Expo | Expo SDK 57.0.34, expo-notifications 57.0.26, expo-constants 57.0.25. Chủ dự án link `@johndanny/ie307-compatibility`. EAS CLI project info và Metro manifest khớp UUID `d1fba001-62f1-40a4-ba62-ec4c5d65fa96`. |
| APK | Cloud Development Client 0.0.1 (1), native source `026115f`, x86_64, target API 36, v2 verified. SHA-256 `ac7cee701cace2ce5fbbca9133c24973f53f974888c931100b603bf849d21c4b`. Đọc trực tiếp resources xác nhận project `travi-mobile-24db8` và sender `405589337206`. Android package và iOS bundle `com.travi.ie307`. Expo Firebase Messaging service và POST_NOTIFICATIONS có trong bản đã cài. |
| AVD | Travi_Android, `emulator-5554`, `sdk_gphone64_x86_64`, Android 16/API 36. GMS 26.45.31 có tiến trình, Android network VALIDATED. Metro 8081 chạy và đã reverse. Ổ C trống 9,63 GB lúc recovery. |
| FCM và bảo mật | Metadata Expo kiểm chỉ đọc trả 0 Android credential record, FCM V1 chưa cấu hình. Enhanced push security ở cả project và account đang tắt. Chờ API v1/IAM và key FCM. Chưa mở live run. |
| Phạm vi build | Config repo thêm owner và `extra.eas.projectId`. Quyền Android do CLI ghi trùng với plugins và APK đã cài nên app config chỉ giữ metadata linkage. ABI, native stack, lockfile và profile giữ nguyên. |

## WP1–WP3 · Probe và quy trình live

Màn **SL00 · Remote push Android** chỉ hiện trong dev Android. Tạo channel `sl00-push` khi bấm **Bật quyền remote push**, kiểm OS permission, yêu cầu UUID hợp lệ, Firebase ADC/backend đã kiểm và mã ghép cặp local. Capture trước linkage cho thấy màn mở, đọc được quyền đang granted và **Đăng ký Expo token** bị chặn bởi thiếu UUID. Không phát sinh Firebase user, FCM token, Expo token hay state live ở bước này.

Thành phần backend là tiến trình loopback riêng trên 8091. Verifier kiểm ID token của đúng Firebase project và provider anonymous. Một UID duy nhất được ghép với mã local, token nằm trong RAM và UI chỉ hiện fingerprint. Chủ dự án xác nhận target trong app. Terminal mới mở lệnh gửi của probe, với scenario và fingerprint hợp lệ. Không có lệnh gửi qua HTTP endpoint. Sender tạo payload generic, một người nhận, UUID fixture, TTL 300 giây và cap 1.024 byte. Listener kiểm marker, UUID, owner và pha event; dọn listener khi kết thúc phiên. Cold tap đọc response sau khi khôi phục phiên. Kết quả runtime cho các nhánh này còn chờ live.

| Cap ngoài fixture | Đã dùng | Giới hạn |
| --- | --- | --- |
| SDK registration chủ động | 0 | 3 |
| Expo send | 0 | 3 |
| Expo getReceipts | 0 | 6, tối đa 2 cho mỗi ticket |
| Send retry | 0 | 0 |
| Groq | 0 | 0 |

### Chuẩn bị của chủ dự án

1. Mở [Android Credentials của project](https://expo.dev/accounts/johndanny/projects/ie307-compatibility/credentials). Chọn Android, `com.travi.ie307`, **Service credentials → FCM V1 service account key**. Xác minh credential thuộc đúng project/sender hiện hành. Nếu trống, chủ dự án duyệt một service account riêng cho FCM và upload JSON trực tiếp vào Expo sau khi kiểm đúng quyền. Giữ JSON ngoài repo. [Expo FCM V1](https://docs.expo.dev/push-notifications/fcm-credentials/)
   Trên dashboard của project mới, wizard **Add application identifier** yêu cầu keystore. Dùng menu FCM riêng từ `apps/mobile`: `npx eas-cli@28.5.0 credentials -p android` → **development → Google Service Account → Manage your Google Service Account Key for Push Notifications (FCM V1) → Set up a Google Service Account Key for Push Notifications (FCM V1)**. Menu này gán credential cho application identifier và không chạy EAS Build.
2. Trong [Firebase Cloud Messaging settings](https://console.firebase.google.com/project/travi-mobile-24db8/settings/cloudmessaging), kiểm API v1. Xác nhận trạng thái Enhanced push security của Expo. Nếu bật, cấu hình access token đúng quyền vào môi trường **backend local**. [Expo push security](https://docs.expo.dev/push-notifications/sending-notifications/#additional-security)
3. Sau khi xác minh credential và xác nhận target, reload Development Build để nhận manifest mới. Nếu lệnh reload/Metro bị policy chặn, dùng giao diện Dev Menu **Reload** và PowerShell Metro hiện có trên máy chủ dự án. Không cần EAS cloud build cho APK đang khớp.

### Runbook sau khi các điều kiện trên đạt

Từ root repo, dùng PowerShell 7. ADC vẫn dùng file Firebase Admin local đã duyệt. Mã ghép cặp do operator giữ cục bộ và nhập trực tiếp vào app, tối thiểu 16 ký tự A–Z, a–z, 0–9, dấu gạch hoặc underscore. Với Enhanced security dùng `enhanced` và nạp `SL00_PUSH_ACCESS_TOKEN` qua secret store local. Với chế độ thường dùng `standard`.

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

## WP4 · Acceptance hiện hành

| ID | Mode | Trạng thái | Actual |
| --- | --- | --- | --- |
| PN-01 | INSPECTION | PASS | Source, lock, signed APK, sender, JS diagnostic trên dev client, GMS, ABI và kết nối kiểm trực tiếp. |
| PN-02 | INSPECTION | BLOCKED | Owner/UUID và Firebase sender đã đối chiếu. Standard security đã được xác minh. Chờ FCM V1, API enablement và IAM. |
| PN-03 | LIVE/native | BLOCKED | Đọc OS permission granted được trên AVD. Ca denied → recovery → channel trước đăng ký chưa chạy. |
| PN-04 | LIVE | BLOCKED | Chưa gọi đăng ký qua Expo, chưa có fingerprint hoặc consent target. |
| PN-05 | FIXTURE | PASS | Thiếu/sai project ID, sai token, lỗi mạng và hạn permit có kiểm. AVD đã hiện lỗi thiếu Expo ID trước linkage. |
| PN-06 | FIXTURE | PASS | Sender backend-only, một recipient, generic payload, cap bytes. Loopback từ chối UID/mã ghép cặp sai, không có route send. |
| PN-07 | LIVE | BLOCKED | L1/L2/L3 chưa gửi. |
| PN-08 | LIVE | BLOCKED | Không có ticket để tra receipt. |
| PN-09 | LIVE | BLOCKED | L1 chưa chạy. |
| PN-10 | LIVE | BLOCKED | L2 chưa chạy. |
| PN-11 | LIVE | BLOCKED | L3 chưa chạy. |
| PN-12 | FIXTURE | PASS | Item error HTTP 200, invalid token, credential và payload rejection có đối chứng, không retry. |
| PN-13 | FIXTURE | PASS | 429/Retry-After, 5xx, timeout, malformed, pending receipt, cap và resume; không blind resend. |
| PN-14 | FIXTURE | PASS | Concurrent/duplicate chỉ một attempt, zombie fingerprint và sai owner không tác động target mới, sai marker/UUID không xử lý. |
| PN-15 | INSPECTION/native | NOT_RUN | Đã rà redaction/bundle/flag và cleanup guard bằng fixture. Chưa có live token, listener hay notification để dọn trên AVD. |
| PN-16 | REGRESSION | PASS | Build API/worker, mobile typecheck, suite 17/17, Auth Emulator 1/1, dev bundle và scan secret marker; APK hiện hành không đổi. |
| PN-17 | INSPECTION | PASS | Evidence, case/target matrix, cap, owner boundary và checkpoint hiện hành. |

## WP5 · Regression, bằng chứng và delta v1.1

- `pnpm build`, `pnpm check:mobile`, `node --test apps/api/sl00.adapters.test.mjs apps/api/sl00.firebase-native-binding.test.mjs apps/api/sl00.push.test.mjs`. Suite 17/17 gồm 12 Expo fixture, 3 adapter fixture và 2 Firebase native binding mock.
- Firebase CLI cache `emulators:exec --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json "node --test apps/api/sl00.firebase.test.mjs"` PASS 1/1. Giữ tách Firebase Emulator và Cloud. Không chạy lại Auth Cloud/Groq/R2, DB hoặc Android 14 probe đã chốt.
- `expo export --platform android --dev` PASS, scan marker chính của credentials trong bundle và Git diff PASS, gồm kiểm bundle thật có probe. App config owner link không đưa Expo access token hoặc FCM key vào app. [Evidence đã lọc](evidence/sl00-expo-push.json) · [Manifest](Release_Manifest.json) · [Checkpoint](../CHECKPOINT.md).
- Delta đề xuất cho Implementation v1.1: ghi mapping Expo owner/UUID ↔ Firebase sender ↔ Android package, cách phân biệt ticket/receipt/quan sát thiết bị, guard UNKNOWN, quy trình proof warm/cold và cleanup. Chờ live trước khi chốt các delta. Binding version/lease, inbox, deep link sản phẩm, outbox production thuộc SL01/SL09.
