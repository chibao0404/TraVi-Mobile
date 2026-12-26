# §98 · F01 · Local operator runbook

Supersedes only the §97 admission procedure below. The historical v1 folder, STOP, sibling tombstone and actual receipts remain read-only. The completed UUID is denied unconditionally, including if copied into v2 or v1 files disappear. No v1 fallback. The observed 1/3 was a spent 1/1 ticket. The two unused requests confer no authority. F01 authorizes zero real requests.

## Precedence and trust
Missing or false WEATHER_LIVE_ENABLED selects FIXTURE. Otherwise the existing strict development, loopback, emulator, test DB and CI guards apply before disk access. Only a trusted local operator on the same account and persistent HOME may provision a future approval, after a separate explicit Owner decision and free-use checks. No approval exists for that now. No public endpoint, mobile input, timer, process restart or server-generated ID grants permission. A digest binds exact bytes, not a signature against a malicious local administrator.

For a future authorized task only, use the existing academic-local profile and privately provision HOME/.travi-weather-v2/<id>/ticket.json outside Git. Exact fields only: id (new lowercase UUIDv4), activated, expires, deadline (approved task deadline, all UTC epoch milliseconds), limit (integer 1–3 within Owner cap). Require activated <= now < expires <= deadline and at most 30 minutes from activation to expiry. Pin WEATHER_ADMISSION_ID and WEATHER_APPROVAL_SHA256 (lowercase SHA-256 of UTF-8 file without BOM) in the operator environment. Never change a descriptor or issue another ID to recover attempts. Unknown ID, mismatch, STOP, expired or missing state denies admission.

## Closure
One local service, one account, one catalog location. Exclusive ACTIVE in the v2 root blocks all IDs, even after crash or expiry. A permanent sibling <id>.consumed and the session's claimed file bind the owner before any reservation. Each miss checks authority and records an exclusive attempt before dispatch. Failure consumes the attempt and closes the adapter. No retry. Files are private. Preserve them and back up the root. This is local filesystem coordination only.

Operator creates STOP inside the active ID directory, stops the API, verifies process exit and no in-flight work, restores fixture and removes approval variables from the launch environment. Only after verifying matching ID, PID, consumed marker, claim and history, archive ACTIVE by renaming it into that session as retired without overwriting anything. Never delete consumed markers. No automatic unlock. After crash or loss, do not recreate, clear, or retry. Keep blocked pending operator reconciliation from trusted backups. Loss of the entire trusted store cannot be detected on a replacement machine. A subsequent independent task needs fresh Owner authorization even after verified closure.

## Evidence ledger
Runtime 024e8c5. LVA01–02 PASS_FRESH offline profile, exclusive admission, durable cap and denial. LVA03 real provider and LVA06 Android INHERITED only from 330220f. LVA04–05 PASS_FRESH mock service and local PG fixture, real mapping INHERITED. LVA07 historical STOP and receipt hashes rechecked, no live launch. See correction ZIP for command logs. No fresh AVD attached. S10/S14/public live component only. Physical/TalkBack NOT_RUN, iOS BLOCKED. E05.01–06 and 28 G1 UAC PARTIAL. GATE 2 OPEN, SL06 NOT_STARTED.

## Historical record only · do not execute

# Weather Live Admission v1.0 · §97

Delta từ e61b7e5c2cde232c168a9f8b00615ce9ccf5590a sau nghiệm thu SL05. Không đổi schema, hợp đồng getWeather, giá, đặt phòng hay layout. GATE 1 CLOSED_WITH_CARRY_OVERS / ANDROID_CORE_ACCEPTED. Giữ nguyên 28 UAC GATE 1 và 6 E05 PARTIAL, E1–E6. GATE 2 OPEN, SL06 NOT_STARTED.

## Quyền và giới hạn

Ngày 23/12/2026 kiểm tra [terms](https://open-meteo.com/en/terms), [pricing](https://open-meteo.com/en/pricing), [forecast](https://open-meteo.com/en/docs). IE307 là demo học tập cục bộ, dữ liệu khách sạn mô phỏng, không quảng cáo, subscription hay giao dịch thật. Free Open Access không khóa, thẻ hoặc dịch vụ trả phí. Giới hạn công bố 600/phút, 5.000/giờ, 10.000/ngày, 300.000/tháng theo IP/ứng dụng. Không biết mức dùng chung IP. Cách tính của nhà cung cấp có thể khác số HTTP. Không dò hạn mức. Ghi nguồn [Open-Meteo](https://open-meteo.com/) theo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). TraVi chuẩn hóa mã và đơn vị, lọc theo kỳ và trình bày bằng tiếng Việt.

Chỉ https://api.open-meteo.com/v1/forecast, GET cho tọa độ catalog công khai 11.94,108.44 tại Asia/Ho_Chi_Minh. Không chuyển UID, token, ID, tiêu chí hoặc ngày người dùng. Yêu cầu 16 ngày với weather_code, precipitation_probability_max, temperature_2m_min, temperature_2m_max. Không redirect, không retry. Timeout tối đa 7 giây. Kiểm tra chuỗi ngày theo lịch địa phương, trường, đơn vị, miền giá trị và null. Giữ 0, không thêm nhiệt độ hoặc giờ phát hành. Ngày thời tiết gồm trả phòng, tính tiền vẫn theo đêm.

## Chạy fixture và kiểm thử

PowerShell tại root với dependency đã có, PostgreSQL tạm loopback, database ie307_sl00_test đã migrate, Auth Emulator demo-ie307-sl00 cổng 9099. Mỗi suite dùng DB sạch, không dùng dữ liệu Owner.

~~~powershell
$env:WEATHER_LIVE_ENABLED='false'
$env:WEATHER_PROFILE=$null
$env:EXPO_PUBLIC_WEATHER_SOURCE=$null
npm.cmd run build
npm.cmd run check:mobile
node scripts/sl00-ci/no-live.mjs
node scripts/sl00-ci/contracts.mjs
node scripts/sl00-ci/audit.mjs
node --test apps/api/test/weather/weather-admission.test.mjs
node --test apps/api/test/weather/sl05.test.mjs
node --test apps/mobile/*.test.mjs
Push-Location apps/mobile
node ../../node_modules/jest/bin/jest.js --config jest.sl01.cjs --runInBand
Pop-Location
~~~

Trên DB demo mới, seed một lần bằng node apps/api/scripts/seed-demo.mjs rồi node apps/api/dist/main.js. Chạy Metro trong terminal riêng.

~~~powershell
$env:EXPO_OFFLINE='1'
$env:EXPO_NO_TELEMETRY='1'
$env:EXPO_NO_DOTENV='1'
$env:EXPO_PUBLIC_SL00_FIREBASE_MODE='fixture'
$env:EXPO_PUBLIC_WEATHER_SOURCE='FIXTURE'
Set-Location apps/mobile
node ../../node_modules/expo/bin/cli start --dev-client --localhost --max-workers 2 --port 8081 --clear
~~~

## Phiên A đã cấp một lần

Các biến sau mô tả phiên kiểm định đã phê duyệt. Không chạy lại sau bàn giao. Backend mặc định fixture nếu cờ thiếu hoặc false. Giá trị khác true/false bị từ chối. CI, GITHUB_ACTIONS, NODE_TEST_CONTEXT không được phép bật live. Không chạy smoke cũ. Không có endpoint chuyển mode. Ticket ngoài repo tại HOME/.travi-weather-v1/ticket.json có id UUID công khai, activated và expires là epoch ms, hạn tối đa 30 phút, mốc chặn riêng 19:57 ngày 23/12/2026 UTC+7. Trần 3 toàn nhiệm vụ, ticket thực tế tự thu hẹp còn 1. Không tái cấp.

~~~powershell
$env:NODE_ENV='development'
$env:BIND_HOST='127.0.0.1'
$env:PORT='3000'
$env:FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099'
$env:WEATHER_PROFILE='academic-local'
$env:WEATHER_LIVE_ENABLED='true'
node apps/api/dist/main.js
~~~

DATABASE_URL do harness cục bộ cấp, cấm cổng 5432. Metro profile thử nghiệm dùng EXPO_PUBLIC_WEATHER_SOURCE=OPEN_METEO với cùng lệnh start. Chuyển profile bằng dừng API, dừng Metro, force-stop app, khởi động lại cặp API và bundle với cấu hình đích. Không có tùy chọn UI. Mọi origin dùng chung nguồn kỳ vọng, kiểm tra lại sau await, cache riêng theo mode, generation, UID, đối tượng và kỳ. Server cache theo nguồn, vị trí và múi giờ, TTL 60 phút, gộp request, cooldown 5 giây. Khi không thể làm mới chỉ giữ bản cũ cùng nguồn và giờ gốc hoặc trả ERROR. Không có fallback sang fixture.

File .travi-weather-v1-consumed bên ngoài thư mục ledger và claimed được tạo độc quyền. Từng attempt được ghi và fsync trước fetch. Lỗi và timeout tiêu lượt, đóng quyền. Không xóa hay sửa ledger, không khởi tạo lại nếu mất dữ liệu. Dừng bằng New-Item -ItemType File "$HOME/.travi-weather-v1/STOP" để chặn lượt mới rồi dừng API. Trả WEATHER_LIVE_ENABLED=false, bỏ WEATHER_PROFILE và khởi động lại ở FIXTURE. Khôi phục profile không tái cấp quyền. Cơ chế chỉ áp dụng cho máy và tài khoản demo tin cậy, không dùng để triển khai công khai.

## Owner retest

Mở S01, dùng kỳ mẫu Đà Lạt, chọn Phòng Sáng → Thời tiết kỳ nghỉ. So fixture với ảnh S20 và biên nhận trong ZIP. Xem các trường days, timezone, fetchedAt, source, coverage, sourceTime. Quay lại, mở từ khách sạn, kiểm tra ngày trả phòng và nhãn nguồn. Đối chiếu sổ đếm trước/sau. Không mở lại outbound để nghiệm thu, muốn gọi thêm cần ủy quyền riêng.
