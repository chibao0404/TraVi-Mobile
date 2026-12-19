# SL00 · Android Development Build và runtime

**GATE 0 OPEN · SL01 NOT_STARTED.** Kiểm trên AVD `Travi_Android` (`emulator-5554`, `sdk_gphone64_x86_64`, Android 16/API 36). Camera sau cấu hình virtual scene và camera trước emulated. Runtime trên điện thoại vật lý còn chờ.

APK Cloud 0.0.1 (1), package `com.travi.ie307`, x86_64, API mục tiêu 36, source `026115f`. Đối chiếu chữ ký v2 và SHA-256 `ac7cee701cace2ce5fbbca9133c24973f53f974888c931100b603bf849d21c4b`. JS/auth đã chạy ở `807638a`; JS media sau sửa ở `27c2c40`. Lockfile, native dependencies, Expo app config và dev project `travi-mobile-24db8` giữ nguyên. [Manifest](Release_Manifest.json) · [Evidence runtime đã lọc](evidence/sl00-android-runtime.json).

## Kết quả kiểm Android

| ID | Kết quả | Phương pháp và quan sát |
| --- | --- | --- |
| AN-01 | PASS | Preflight đọc commit/lockfile, Node/pnpm/JDK và AVD; ổ C trống 11,27 GB trước boot. Đối chiếu cấu hình APK/Firebase, target, ABI, Metro 8081 và verifier 8090. |
| AN-02 | PASS | `adb install -r` thành công. Xác minh riêng Dev Launcher bằng activity, sau đó mở MainActivity qua URL dev client. UI hierarchy hiển thị màn SL00, chế độ Cloud và các probe. Lệnh khởi động Metro qua công cụ bị policy chặn; chủ dự án chạy lệnh PowerShell trực tiếp. |
| AN-03 | PASS | Firebase SDK trên Android đăng nhập Anonymous; backend xác minh token đầu và token qua force refresh cùng project, UID và provider. |
| AN-04 | PASS | Đăng ký Email/Password test trên native, backend xác minh token, sign-out và sign-in lại đúng UID, force refresh và verify thành công. |
| AN-05 | PASS | Hai ca tạo 2 và xóa 2 tài khoản qua SDK. Client hết phiên test. Bằng chứng sign-out ở phạm vi client session. |
| AN-06 | PASS | Android system photo picker mở mà không yêu cầu quyền thư viện toàn phần. Back báo đã hủy. Chọn duy nhất fixture REF-01 và preview tải 1536×864. |
| AN-07 | PASS | Từ chối camera, UI mở đường App info → Permissions → Camera. Cấp lại, kiểm hủy và chụp bằng camera giả lập, preview tải 1440×1920. |
| AN-08 | FAIL | Chạy ghi, dừng và phát lại trong app. Chủ dự án không nghe được. Clip AAC mono dài 7,02 s, 91.678 byte, RMS khoảng −64,59 dBFS. Android ghi nhận AudioTrack phát. Anh đã tăng input Windows và nghe đoạn kiểm thử của Windows bình thường. Clip Android mới dài 3,23 s, RMS −44,11 dBFS, cao hơn 20,49 dB. Android ghi nhận luồng phát. Chờ anh xác nhận nghe rõ. |
| AN-09 | PASS | Sau khi sửa cleanup, chạy lại picker và camera. Mỗi lượt xóa 1 file cache và đọc lại vắng mặt. SHA-256 file nguồn trên AVD giữ nguyên. Một bản cache do phiên lỗi tạo được đối chiếu SHA-256 và dọn riêng. Đã dọn thêm 1 clip bằng nút trong app và xác nhận thư mục cache audio không còn file. Không đưa audio vào Git hay evidence. |
| AN-10 | PASS | Ghi và đọc sentinel riêng qua SecureStore, force-stop và mở lại app qua dev client, PID đổi 2617 → 6452. Đọc lại đúng sau relaunch, sau đó xóa và đọc lại vắng mặt. |
| AN-11 | FAIL | Chủ dự án không nghe được lần đầu. Bản chỉnh chọn đích danh giọng Việt, Android tạo Speech AudioTrack, Windows đo được tín hiệu và SDK báo đã ngừng sau Stop. Anh thử bản chỉnh vẫn chưa nghe. Chưa kiểm Stop bằng tai. Đã thấy Media volume AVD tăng từ 5/15 lên 15/15. Chờ anh xác nhận kết quả nghe ở mức mới. |
| AN-12 | NOT_RUN | Đã từ chối rồi cấp lại thông báo. Lập lịch khi app foreground, UI hierarchy của khay hệ thống có đúng tiêu đề và nội dung. Xác nhận hiển thị từ chủ dự án còn chờ. Background và remote push NOT_RUN. |
| AN-13 | PASS | Camera, mic và notification báo thiếu quyền và hướng Settings hoặc Retry. Đã kiểm recovery camera/notification. Bỏ reverse 8090 làm UI báo đúng lỗi kết nối. Gắn lại reverse, probe về HTTP 401 như dự kiến khi thiếu token. Mic cấp lại thành công và SDK tạo clip có thể giải mã. |
| AN-14 | PASS | Typecheck mobile, build API/worker, test binding 2/2, Firebase Auth Emulator fixture 1/1, kiểm diff và lockfile. Ghi các mức build, launcher, JS và native tách biệt. |

## Thay đổi và lệnh đã chạy

- `807638a` bổ sung probe Android, so khớp định danh phiên ở verifier và thêm test project/UID/provider. `27c2c40` sửa lỗi dọn ảnh khi audio player chưa có nguồn. Nguyên nhân đã đối chiếu với `replace(null)` yêu cầu nguồn không-null ở Expo Audio Android.
- `pnpm build`, `pnpm check:mobile`, `node --test apps/api/sl00.firebase-native-binding.test.mjs` và Firebase CLI cache `emulators:exec --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json "node --test apps/api/sl00.firebase.test.mjs"` đã qua. Android Hermes export qua ở cả `807638a` và `27c2c40` như kiểm tra bundle độc lập.
- `adb -s emulator-5554 install -r <APK Cloud>`, `adb reverse`, deep link dev client, `dumpsys activity`, `uiautomator dump` và SHA-256 đối chiếu trực tiếp trên target. Không tái build APK vì native config, dependencies và ABI khớp. Không gỡ hoặc clear dữ liệu app.
- Hai tài khoản test đã được SDK xóa. Sentinel và bản fixture staging của lượt chạy đã xóa. Không lưu khóa, mật khẩu, token, ảnh chụp hoặc audio vào evidence. Không gửi media ra ngoài.

## Điều tra âm thanh sau khi chủ dự án báo không nghe

- AVD ghi nhận mic đã cấp quyền, recorder chạy và playback tạo AudioTrack. Giải mã cục bộ qua ADB và FFmpeg, giữ metadata đo được. Mức RMS rất thấp. Kết quả này chưa xác định chất lượng mic Windows, passthrough vào AVD hay mức tín hiệu khi nói.
- Android media volume ở 5/15, tuyến speaker không bị mute. Cấu hình Windows dùng loa và mic mảng Realtek. Test âm đối chứng Windows có đỉnh khoảng 0,06. Preview nhạc chuông hệ thống trên AVD tạo track nhưng đầu ra Windows gần nền, khoảng 0,000017. Không lưu thay đổi nhạc chuông.
- Nguồn `a8cb120` chọn trực tiếp voice identifier tiếng Việt và truyền mã ngôn ngữ `vi` cho API Android. Typecheck PASS. Khi chạy lại có Speech AudioTrack mới, đỉnh đầu ra Windows 0,010315 so với nền 0; sau bấm Stop, SDK báo không còn phát. Đây là số đo trên đầu ra Windows và trạng thái SDK. Log AudioHardening ghi điều kiện có thể mute engine khi chạy nền ở lần đầu, chưa xác định đó là nguyên nhân.

## Thao tác để chốt phần nghe và nhìn

Đã đối chiếu clip Android mới sau khi anh chỉnh input Windows. Đang chờ xác nhận nghe rõ clip mới và nghe được TTS ở media volume Android 15/15. Giữ Metro ở cổng 8081 và verifier ở 8090.

1. Bấm **Ghi audio**, cấp quyền, nói một câu thử không có dữ liệu cá nhân. Sau khoảng ba giây, bấm **Dừng ghi**, rồi **Phát lại audio**. Xác nhận có nghe được câu vừa nói. Giữ clip trong app để đối chiếu metadata và dọn bằng **Kết thúc và dọn media tạm**.
2. Bấm **Đọc câu mẫu**, nghe tiếng Việt rồi bấm **Dừng TTS** trong lúc đang đọc. Xác nhận nghe được và âm thanh dừng.
3. Mở khay Android, kiểm **Kiểm thử IE307 · SL00**. Có thể phát lại thông báo bằng **Thông báo cục bộ**. Sau rà, bấm **Dọn thông báo test**.

Remote Expo push trên cấu hình được duyệt, iOS Development Build trên macOS/Xcode và CI native preview là các đề xuất cho lượt riêng. Giữ các yêu cầu trên thiết bị thật và điều kiện đóng GATE 0 theo Verification Plan.
