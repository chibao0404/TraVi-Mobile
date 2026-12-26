# Chạy TraVi trên Android từ bản clone mới

[README](../README.md) · [Tình trạng Gate 2](Gate2-Checkpoint.md)

Mục tiêu là mở ứng dụng trên Android Emulator với API và PostgreSQL local, đăng nhập bằng Auth Emulator và xem danh mục phòng mẫu. Lần cài đầu cần mạng tải dependency. Không cần API key, dự án Firebase thật hay APK của người bàn giao. Các lệnh dưới đây dành cho Windows x64 và PowerShell 7. Mở mỗi terminal ở thư mục gốc repo.

## 1. Chuẩn bị máy

| Công cụ | Cách kiểm tra |
| --- | --- |
| Git, Node.js 24.18.x, npm và pnpm 11.25.0 | `git --version`, `node -v`, `npm.cmd -v`, `pnpm.cmd -v` |
| PowerShell 7, PostgreSQL 18 (môi trường tham chiếu 18.3) | `pwsh -v`. Script demo tìm `postgres.exe` và `initdb.exe` tại `C:\Program Files\PostgreSQL\18\bin`. |
| Android Studio, JDK 17, SDK Platform 36, Build Tools, Platform Tools và Android Emulator | Cấu hình JAVA_HOME, ANDROID_HOME và thêm platform-tools vào PATH. Kiểm tra `java -version` và `adb version`. Tạo AVD x86_64 riêng, Android 36, trong Device Manager. |

Dùng tài khoản Windows thường và một thư mục ngắn như `C:\dev`. Nếu chưa có pnpm, chạy `npm.cmd install -g pnpm@11.25.0`. Nếu đã làm phần Bắt đầu của README, bỏ qua khối sau.

```powershell
git clone --branch feat/sl06-gate2-completion https://github.com/chibao0404/TraVi-Mobile.git travi
cd travi
pnpm.cmd install --frozen-lockfile --strict-peer-dependencies
```

<a id="2-kiem-tra-ban-build"></a>
## 2. Kiểm tra bản build

Dùng terminal mới không có khóa dịch vụ, biến môi trường cloud hoặc URL database dùng chung. Chỉ dùng bản checkout riêng. Đọc [.env.example](../.env.example) để tham khảo. Không cần chép file bí mật từ máy khác.

```powershell
git branch --show-current
git log -1 --oneline
npm.cmd exec --yes --package=firebase-tools@16.0.1 -- firebase --version
$env:DATABASE_URL='postgresql://127.0.0.1:55432/ie307_sl00_dev'
pnpm.cmd --dir apps/api exec prisma generate
Remove-Item Env:DATABASE_URL
pnpm.cmd build
pnpm.cmd check:mobile
pwsh -NoProfile -File scripts/sl01-demo.ps1 -Mode Api -CheckOnly
pwsh -NoProfile -File scripts/sl01-demo.ps1 -Mode Metro -CheckOnly
```

URL trên chỉ dành cho sinh Prisma Client. Lệnh Firebase đầu tiên chuẩn bị cache cho launcher offline. Chỉ tiếp tục khi các lệnh thành công. Hai bước cuối phải trả về thông báo prerequisites OK.

## 3. Tạo development APK trên máy của bạn

Trong checkout mới, đóng Metro nếu đang chạy. Chỉ dùng file Firebase giả do script tạo cho project `demo-ie307-sl00`. Nếu đã có file của project khác, chuyển sang checkout sạch. Không ghi đè file đó.

```powershell
node scripts/prepare-android-fixture.mjs
Push-Location apps/mobile
node ../../node_modules/expo/bin/cli prebuild --platform android --no-install
Pop-Location
Push-Location apps/mobile/android
.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=x86_64
Pop-Location
Test-Path apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

Chờ Gradle báo BUILD SUCCESSFUL và kiểm tra kết quả True. Lần đầu Gradle cần tải dependency. Chỉ dùng tùy chọn offline khi đã có đủ cache. Thay đổi JS thông thường chỉ cần Metro. Thay đổi native có thể cần build lại. Không commit tệp sinh tự động.

## 4. Khởi động demo

Giữ ba terminal mở ở thư mục gốc. Dùng cổng 3000 cho API, 9099 cho Auth Emulator và 8081 cho Metro. Đây là cấu hình mặc định. Các cổng 3060–3062 chỉ dùng cho harness thử nghiệm riêng.

**Terminal A · Auth, PostgreSQL, seed, worker và API**

```powershell
$env:AI_LIVE_ENABLED='false'
$env:WEATHER_LIVE_ENABLED='false'
pwsh -NoProfile -File scripts/sl01-demo.ps1 -Mode Api
```

Script [sl01-demo.ps1](../scripts/sl01-demo.ps1) gọi [sl00-postgres.ps1](../scripts/sl00-postgres.ps1) với `-ServeIdentity`. Nó tạo PostgreSQL tạm ở cổng loopback tự chọn, áp migration, chạy `apps/api/seed-demo.mjs`, kiểm tra worker, rồi khởi động worker booking và API. Không chạy thêm một Auth Emulator, seed hay worker khác. Mỗi lần khởi động lại có dữ liệu mới.

**Dữ liệu demo phong phú hơn, không bắt buộc.** Sau `seed-demo.mjs`, chạy `node apps/api/seed-demo-places.mjs` với cùng `DATABASE_URL` để có 38 khách sạn, 66 phòng tại 14 điểm đến trên cả nước và 9 nhà hàng tại Đà Lạt, tồn phòng 90 ngày. Trợ lý vẫn chỉ hỗ trợ Đà Lạt. Chạy lại được, chỉ bổ sung ngày còn thiếu. Nhà hàng mới có trong database, chưa có API hay màn hình. Phòng, giá và giờ mở cửa là mô phỏng. Ảnh WebP lấy từ Wikimedia Commons, tác giả và giấy phép ghi trong [Demo_Places.json](../packages/test-fixtures/data/Demo_Places.json).

**Terminal B · kiểm tra API và chạy Metro**

```powershell
Invoke-RestMethod http://127.0.0.1:3000/health/live
Invoke-RestMethod http://127.0.0.1:3000/health/ready
$env:EXPO_PUBLIC_SL06_FIXTURE='0'
$env:EXPO_PUBLIC_FIREBASE_EMULATOR_URL='http://10.0.2.2:9099'
pwsh -NoProfile -File scripts/sl01-demo.ps1 -Mode Metro
```

Chờ readiness báo `ok`. Nếu chưa sẵn sàng, kiểm tra terminal A. Android Emulator dùng `10.0.2.2` để kết nối về máy host.

**Terminal C · cài và mở ứng dụng**

Mở AVD sạch trong Android Studio. Xác nhận đúng serial bằng `adb devices`. Thay giá trị mẫu nếu serial khác. Chỉ cài vào AVD demo chưa có app cùng package.

```powershell
Invoke-WebRequest http://localhost:8081/status | Select-Object StatusCode
adb devices
$serial='emulator-5554'
adb -s $serial install apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
adb -s $serial reverse tcp:8081 tcp:8081
adb -s $serial shell am start -a android.intent.action.VIEW -d 'exp+travi-mobile://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081' com.travi.ie307
```

Nếu màn hình development client chưa tự kết nối, mở app vừa cài và nhập `http://127.0.0.1:8081` sau bước adb reverse. Không dùng chế độ Device của script cũ với APK mới build vì chế độ đó kiểm tra hash của APK trên máy tham chiếu.

## 5. Kiểm tra nhanh và kết thúc

1. Mở ứng dụng bằng phiên khách. Dùng ngày còn tồn trong danh mục demo, chọn 2 khách và nhập ngân sách **cho cả kỳ**. Không dùng thông tin cá nhân thật.
2. Mở chi tiết một phòng, đối chiếu giá với danh sách và thử so sánh hai phòng. Nếu chỉ có một phòng, tăng ngân sách hoặc đổi ngày.
3. Mở thời tiết và kiểm tra nhãn nguồn hoặc trạng thái thiếu dự báo. Quay lại biểu mẫu để thay ngày.
4. Mở Trợ lý và kiểm tra nhu cầu đang chọn. Đây là chế độ mô phỏng. Xem [lỗi đã biết](Gate2-Checkpoint.md) trước khi đánh giá thay đổi ngân sách.

Dừng Metro và API bằng Ctrl+C, chờ script dọn dịch vụ tạm rồi đóng AVD. Kiểm tra `git status --short` trước khi commit. Không dùng `git add .` với tệp sinh từ Android hoặc Firebase.

| Triệu chứng | Cách xử lý |
| --- | --- |
| Không clone được hoặc báo repository not found | Đăng nhập đúng tài khoản GitHub đã nhận quyền đọc repo riêng tư. Kiểm tra tên nhánh. |
| Firebase báo thiếu cache | Trong terminal mới có mạng, chạy lại lệnh npm.cmd ở bước 2 bằng cùng tài khoản Windows. Kiểm tra đúng phiên bản 16.0.1. |
| Prisma hoặc PostgreSQL không khởi động | Xem lỗi đầu tiên ở terminal A. Kiểm tra PostgreSQL 18 trong đường dẫn ở bước 1, quyền ghi thư mục tạm và tiến trình cũ. Không chuyển sang DB dùng chung. |
| Gradle không tìm SDK | Kiểm tra ANDROID_HOME và SDK Manager. Cài đúng SDK hoặc thành phần Gradle báo thiếu, mở lại PowerShell. |
| Ứng dụng không vào được API | Kiểm tra health/ready, cổng 9099 và địa chỉ host 10.0.2.2. Gỡ biến EXPO_PUBLIC_SL06_FIXTURE cũ trong terminal Metro và khởi động lại Metro. |
| Máy ảo chưa thấy bundle | Kiểm tra serial, Metro trả 200, chạy lại adb reverse. Dùng development client của dự án, không dùng Expo Go. |
| Đã có app khác chữ ký | Tạo AVD sạch. Không gỡ app hoặc xóa dữ liệu trên thiết bị đang dùng. |

Khi báo lỗi, gửi commit, phiên bản công cụ, bước thất bại và log đã ẩn thông tin riêng tư. Hướng dẫn này được đối chiếu với source. Cần xác nhận lại trọn quy trình trên máy Windows thứ hai.
