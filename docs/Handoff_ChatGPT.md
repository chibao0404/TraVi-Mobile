# Bàn giao · 27/12/2026

Nhánh `feat/sl06-travel-planner`. Xem `git log` để biết commit mới nhất. Không reset, checkout, stash, clean hay đổi nhánh. Không làm trên `main`. Chỉ commit hoặc push khi chủ dự án yêu cầu.

## Đọc trước
1. [AGENTS.md](../AGENTS.md) và `AGENTS.md` gần nhất trong thư mục sẽ sửa.
2. Mục "Demo change request · 27/12/2026" trong [CHECKPOINT.md](../CHECKPOINT.md).
3. [Local_Runbook.md](Local_Runbook.md).

## Quy tắc chủ dự án đã chốt
- Mọi dữ liệu trong app lấy từ backend và PostgreSQL thật. Không bịa đánh giá, tọa độ, giá hay cảnh báo.
- Không hiện chữ "demo", "mô phỏng", "minh họa" trong app.
- Chat đổi nhu cầu tìm phòng ngay, không hỏi xác nhận.
- Commit và PR không ghi tên công cụ AI.
- Khóa API nằm ngoài repo, trong `~/.config/travi/`. Không in, không dán vào chat, không commit.
- Không sửa migration đã chạy. Thay đổi bảng thì thêm migration mới.

## Khởi động trên máy này
Chạy từ thư mục gốc, mỗi khối một cửa sổ. PostgreSQL ở cổng 55432, địa chỉ nằm trong `.env`.

Auth Emulator, cổng 9099. Tài khoản chỉ nằm trong RAM, tắt là mất và phải tạo lại trong app:
```bash
npm exec --offline --yes --package=firebase-tools@16.0.1 -- firebase emulators:start --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json
```
Dịch lại sau khi sửa backend:
```bash
node node_modules/typescript/bin/tsc -p apps/api/tsconfig.json && node node_modules/typescript/bin/tsc -p apps/worker/tsconfig.json
```
API, cổng 3000:
```bash
set -a; . ./.env; . ~/.config/travi/deepseek.env; WEATHER_LIVE_ENABLED=true; WEATHER_PROFILE=demo; set +a; node apps/api/dist/main.js
```
Worker (xử lý đặt phòng và thông báo thời tiết):
```bash
set -a; . ./.env; set +a; node apps/worker/dist/main.js --bookings
```
Metro, cổng 8081:
```bash
set -a; . ./.env; set +a; export EXPO_PUBLIC_API_HOST=127.0.0.1 EXPO_PUBLIC_SL06_FIXTURE=0 EXPO_PUBLIC_WEATHER_SOURCE=OPEN_METEO EXPO_OFFLINE=1; cd apps/mobile && node ../../node_modules/expo/bin/cli start --dev-client --localhost --port 8081
```
Điện thoại cắm USB:
```bash
for p in 3000 8081 9099; do adb reverse tcp:$p tcp:$p; done
```

## Test
- Mobile: trong `apps/mobile`, chạy Jest với cấu hình `jest.sl01.cjs`, rồi `tsc --noEmit`.
- Backend: `node --test` với file trong `apps/api/test/**`. Test có database cần một cụm PostgreSQL riêng, database tên `ie307_sl00_test`, đã chạy `prisma migrate deploy`. Không trỏ test vào cổng 55432 vì test xóa dữ liệu.
- Hợp đồng API: `node scripts/sl00-ci/contracts.mjs`, phải ra 54 operations.

## Việc còn lại, theo thứ tự nên làm
1. **Thông tin khách khi đặt phòng.** Hiện tài khoản chỉ có email và mật khẩu, đơn đặt không hỏi họ tên và số điện thoại.
2. **Thanh toán trước, bắt buộc với Flash Sale.** App chưa thu tiền. Chủ dự án phải chọn cổng thử nghiệm hay cổng thật trước khi làm. Cần thời hạn giữ phòng khi chờ trả tiền và trả lại suất khi quá hạn.
3. **Tọa độ còn thiếu: 14 khách sạn và 4 nhà hàng.** Tra OpenStreetMap không thấy: River Prince, Kỳ Hòa, Dalat Plaza, Bạch Đằng, Cali Phú Quốc, Tân Minh Thoại, OCAP, Vịnh Xanh Hạ Long, Ruộng Bậc Thang Sa Pa, Biển Ngọc Quy Nhơn, Dalat House, Tâm Châu, Cơm Tấm Cô Thu, Mai Anh Đào. Khách sạn Mẫu A–D không có thật. Nơi thiếu tọa độ không hiện khoảng cách. Thêm vào `hotelPoints` hoặc `restaurantPoints` trong `Demo_Attractions.json` kèm nguồn, không đoán.
4. **Bão và đền bù.** Chưa có nguồn tin bão chính thức và chủ dự án chưa chốt mức đền bù. App chỉ báo mức gió, mưa từ dự báo đã lưu và chính sách hủy của đơn.
5. **Đẩy thông báo khi app đóng.** Thông báo hằng ngày được hẹn sẵn trên máy. Cảnh báo mới chỉ tới sau khi mở app. Muốn đẩy từ server cần `google-services.json` của dự án Firebase thật và bản APK mới.
6. API vẫn trả giá thật của Flash Sale sắp mở. App chỉ che bằng "xxx", nên che ở server.
7. Chưa có test tải, test bảo mật chuyên sâu và test iOS.
