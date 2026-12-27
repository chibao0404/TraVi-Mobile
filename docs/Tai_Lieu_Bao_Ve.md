# TraVi: mã nguồn và cách vận hành (tài liệu ôn bảo vệ)

Viết ngày 27/12/2026 theo mã trên nhánh `feat/sl06-travel-planner`. Mở file được dẫn để xem chi tiết.

## 1. TraVi là gì

Ứng dụng di động tìm, so sánh và đặt phòng khách sạn, có trợ lý chat, lịch trình du lịch, thời tiết, Flash Sale, theo dõi giá và thông báo. Đồ án chỉ làm phía khách; chưa thu tiền trong ứng dụng.

Ba câu nên thuộc:

1. **LLM chỉ đọc câu chat thành dữ liệu có cấu trúc.** Giá, phòng trống, đặt phòng và quyền xem dữ liệu do backend quyết định từ cơ sở dữ liệu.
2. **Đặt phòng là một transaction có khóa dòng**, nên hai người không thể lấy cùng một phòng cuối.
3. **Trợ lý không tự đặt phòng.** Nó dừng ở báo giá, khách bấm xác nhận.

## 2. Kiến trúc và công nghệ

```text
App (Expo / React Native)
   │  HTTP + token Firebase, Socket.IO
   ▼
API (NestJS) ──► DeepSeek (đọc câu chat)     Open-Meteo (thời tiết)
   │
   ▼
PostgreSQL ◄── Worker (pg-boss: xác nhận đơn, hết hạn, thông báo, giá)
```

| Phần | Công nghệ |
|---|---|
| App | Expo 57, React Native 0.86, Redux Toolkit + RTK Query, SecureStore |
| API | NestJS 11, Prisma 7, zod |
| Dữ liệu | PostgreSQL 18, hàng đợi pg-boss chạy ngay trên PostgreSQL |
| Đăng nhập | Firebase Authentication (máy dev dùng Auth Emulator) |
| LLM | DeepSeek `deepseek-flash`; hỗ trợ thêm Groq |
| Thời tiết | Open-Meteo |

Đây là **monorepo pnpm**, một kho chứa nhiều gói:

| Thư mục | Nội dung |
|---|---|
| [apps/api](../apps/api/src/) | Backend |
| [apps/worker](../apps/worker/src/main.ts) | Chạy tác vụ nền |
| [apps/mobile](../apps/mobile/src/) | Ứng dụng |
| [packages/contracts](../packages/contracts/spec/openapi.json) | Hợp đồng API (OpenAPI, 72 thao tác) |
| [infra/prisma](../infra/prisma/schema.prisma) | Schema và migration |

## 3. Chạy hệ thống

Cần 4 tiến trình: PostgreSQL, Firebase Auth Emulator, API kèm worker, Metro. Hướng dẫn cài đặt đầy đủ ở [Getting-Started](Getting-Started.md).

```bash
pnpm build
```

```bash
firebase emulators:start --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json
```

```bash
node apps/worker/dist/main.js --bookings
```

```bash
node apps/api/dist/main.js
```

```bash
pnpm --filter @ie307/mobile exec expo start --dev-client
```

Biến môi trường nằm trong `.env` (mẫu ở [.env.example](../.env.example)). Khóa thật để ngoài kho mã.

| Biến | Để làm gì |
|---|---|
| `DATABASE_URL` | Kết nối PostgreSQL |
| `AI_LIVE_ENABLED`, `AI_PROVIDER`, `DEEPSEEK_API_KEY` | Bật LLM thật. Không bật thì trợ lý dùng bộ đọc nội bộ |
| `WEATHER_LIVE_ENABLED`, `WEATHER_PROFILE` | Bật dự báo thật |
| `BIND_HOST` | Mặc định 127.0.0.1; điện thoại nối qua USB (`adb reverse`) |

## 4. Đường đi của một yêu cầu thường

Ví dụ bấm tìm phòng: app → `Guard` kiểm tra token Firebase ([auth.guard.ts](../apps/api/src/modules/identity/auth.guard.ts)) → controller nhận HTTP → service chạy nghiệp vụ và truy vấn → trả JSON đúng hợp đồng.

Controller không chứa nghiệp vụ. Service quyết định giá và tồn phòng; không nhận giá từ app.

## 5. Trợ lý chat

### 5.1 Các bước của một lượt

1. App gửi `POST /assistant/turns`, nhận ngay mã 202. Xử lý chạy nền.
2. App hỏi lại mỗi 2 giây cho tới khi xong.
3. Backend chặn trước phần riêng tư: tin có email, đường dẫn hoặc dãy số dài **không gửi cho LLM**.
4. Backend gom dữ liệu gửi LLM: câu mới, vài câu trước, nhu cầu đang chọn, tên nơi và khách sạn kèm **mã tạm** (`t1`, `p3`, `h5`). Không gửi giá, id thật, đơn đặt hay hồ sơ.
5. LLM trả **một đối tượng JSON** theo schema cố định.
6. Backend kiểm tra schema, đổi mã tạm thành id thật. Sai thì bỏ cả đối tượng và dùng bộ đọc dự phòng.
7. Rẽ nhánh theo `intent`, truy vấn DB, tự viết câu trả lời.
8. Trước khi lưu, kiểm tra lại dữ liệu chưa đổi (phòng còn đúng phiên bản, nhu cầu chưa đổi).

File chính: [turn-workflow.ts](../apps/api/src/modules/assistant/workflow/turn-workflow.ts), [reading.ts](../apps/api/src/modules/assistant/chat/reading.ts), [live-model.ts](../apps/api/src/modules/assistant/model/live-model.ts).

### 5.2 Cấu trúc LLM trả về

LLM chỉ ghi trường khách có nói; trường vắng mặt nhận giá trị mặc định.

| Trường | Ý nghĩa |
|---|---|
| `question_valid`, `invalid_reason` | Câu có nằm trong phạm vi không, vì sao không |
| `intent` | Loại việc: `SEARCH`, `ABOUT`, `ABOUT_ALL`, `BOOK`, `COMPARE`, `UPGRADE`, `WATCH_PRICE`, `CANCEL_POLICY`, `TRIP`, `TRIP_EDIT`, `WEATHER`, `STAY_WEATHER`, `MY_BOOKING`, `SERVICE`, `NONE` |
| `service_topic`, `booking_request` | Chi tiết cho câu hỏi dịch vụ và yêu cầu với đơn đã đặt |
| `destination` | `cities` (mã), `unlisted` (nơi TraVi chưa có) |
| `hotels`, `unknown_hotels`, `picks`, `asks` | Khách sạn nhắc tới, vị trí trong danh sách vừa hiện, điều muốn hỏi |
| `stay` | `check_in`, `check_out`, `nights`, `extra_nights`, `unclear` |
| `guests`, `rooms` | Tổng số, thêm bớt, mỗi phòng mấy người |
| `price` | `min_vnd`, `max_vnd`, `per` (đêm hay cả kỳ), `no_limit` |
| `location` | Gần đâu, khoảng cách (mét), gần thiên nhiên, xa trung tâm |
| `wants`, `drops` | Điều muốn thêm và điều bỏ đi |
| `sort`, `exclude_shown`, `new_search` | Cách xếp, xem nơi khác, tìm lại từ đầu |
| `trip` | Sở thích, nhịp đi, nơi muốn ghé hoặc tránh, ngân sách, đổi khách sạn |

Ví dụ "ks co ho boi o nha trag, 2 lon 1 be, duoi 2tr" cho ra:

```json
{"intent":"SEARCH","destination":{"cities":["t33"]},"guests":{"total":3},
 "price":{"max_vnd":2000000},"wants":{"facilities":["pool"]}}
```

Ví dụ "bỏ Chợ Đà Lạt" khi đang có lịch:

```json
{"intent":"TRIP_EDIT","trip":{"avoid":["p3"]}}
```

(Mã `t33`, `p3` chỉ để minh họa; mỗi lần gọi mã được đánh lại theo danh sách gửi kèm.)

### Sở thích trong lịch trình được tìm ở đâu

LLM trả `trip.themes`, ví dụ `["COFFEE"]`. Backend chỉ chọn nơi có nhãn đó trong cột `tags`; không nơi nào có thì nói TraVi chưa có. Nhiều nơi khớp thì ưu tiên nơi coi đó là đặc trưng chính (nhãn đứng đầu), rồi nơi giá thấp hơn ([trip-chat.ts](../apps/api/src/modules/assistant/chat/trip-chat.ts)).

| Nhãn | Ý nghĩa | Gắn cho |
|---|---|---|
| `COFFEE`, `HOTPOT`, `GRILL`, `BROKEN_RICE`, `NOODLES`, `VEGETARIAN`, `SEAFOOD`, `EUROPEAN` | cà phê, lẩu, đồ nướng, cơm tấm, bún phở, chay, hải sản, món Âu | bảng `restaurant` |
| `FLOWERS` | ngắm hoa | bảng `attraction` |

Nhãn được gắn một lần từ mô tả món trong migration [place_themes](../infra/prisma/migrations/20261227090000_place_themes/migration.sql). Database kiểm tra chỉ nhận đúng các giá trị trên. Quán "Món Việt" chung chung không có nhãn.

**Nguồn quán cà phê và quán chay:** 81 quán lấy từ OpenStreetMap ngày 27/12/2026 (giấy phép ODbL), chỉ lấy nơi có ghi giờ mở cửa. Nguồn không ghi giá nên giá để trống; lịch trình ghi "Chưa rõ giá" và không cộng vào chi phí. Quán cà phê có cờ `drink`: chỉ vào lịch khi khách muốn, không thay bữa trưa hay tối.

**Hạn chế:** quán chay vẫn có thể được chọn làm bữa ăn cho khách không nhắc tới chay, và khách ăn chay chưa chắc mọi bữa đều chay. Khi không có LLM, bộ dự phòng đọc từ trong câu để suy ra nhãn, nhưng vẫn so theo nhãn.

### 5.3 Câu không hợp lệ

`question_valid=false` thì app hiện nhãn lý do; câu chữ do server viết sẵn, không lấy từ LLM.

| Lý do | Nhãn trên app |
|---|---|
| `OUT_OF_SCOPE` | Ngoài phạm vi hỗ trợ |
| `CODING` | Yêu cầu lập trình |
| `OTHER_PEOPLE_DATA` | Thông tin của người khác |
| `SYSTEM_PROBE` | Can thiệp hệ thống |
| `INAPPROPRIATE` | Nội dung không phù hợp |
| `UNCLEAR` | Chưa rõ ý |
| `PERSONAL_DATA` | Có thông tin riêng tư (server tự chặn, không qua LLM) |

Biến này chỉ quyết định **thông báo**. Quyền xem đơn vẫn do backend kiểm tra theo token, nên LLM phân loại sai cũng không lộ dữ liệu người khác.

### 5.4 Vì sao thiết kế như vậy

- **Không dùng luật từ khóa làm chính:** khách gõ sai, thiếu dấu, nói vòng; luật không theo kịp.
- **Không để LLM trả lời tự do:** dễ bịa giá, phòng, tiện nghi.
- **Không phải RAG đầy đủ:** dữ liệu khách sạn có cấu trúc, truy vấn SQL chính xác hơn tìm đoạn văn.
- **Mã tạm thay id:** ngắn hơn, LLM không biết id thật, mã lạ bị loại.
- **Bộ đọc dự phòng:** LLM lỗi, chậm quá 10 giây hoặc hết hạn mức thì app vẫn tìm được, kém thông minh hơn. 5 lỗi liên tiếp thì ngừng gọi 60 giây.

### 5.5 Giới hạn và chi phí

- Mỗi người 20 tin mỗi phút, 300 tin mỗi ngày; server xử lý 2 lượt cùng lúc.
- Server tự giới hạn gọi DeepSeek 60 lần mỗi phút, 1.000 lần mỗi ngày.
- Mỗi tin nhắn một lần gọi, khoảng 1,2 giây. Lịch trình gọi thêm một lần viết lời giới thiệu; thời tiết kỳ ở gọi thêm tối đa hai lần.
- Chi phí đo được: xem [LLM_Cost](LLM_Cost.md).

## 6. Tìm phòng và giá

- Lọc theo nơi, ngày, số khách, ngân sách; chỉ trả phòng còn đủ mọi đêm ([catalog.service.ts](../apps/api/src/modules/catalog/catalog.service.ts)).
- Không đủ chỗ trong một phòng thì ghép nhiều phòng **cùng một khách sạn** ([combos.ts](../apps/api/src/modules/catalog/combos.ts)).
- Giá lưu theo từng đêm; có giá ngày thường, cuối tuần (thứ Sáu đến Chủ nhật) và ngày lễ ([pricing.service.ts](../apps/api/src/modules/pricing/pricing.service.ts)).
- Khách sạn "Được tài trợ" đứng trước nhưng phải đáp ứng đúng yêu cầu ([ads.service.ts](../apps/api/src/modules/ads/ads.service.ts)).

## 7. Đặt phòng (phần hay bị hỏi)

| Bước | Điều xảy ra |
|---|---|
| 1. Báo giá | Server chốt giá từng đêm và chính sách, hiệu lực **5 phút** ([quote-issue.ts](../apps/api/src/modules/bookings/quote-issue.ts)) |
| 2. Đặt | Một transaction khóa nhu cầu, báo giá, loại phòng, giá, tồn (`FOR UPDATE`) theo thứ tự cố định để tránh deadlock ([booking.locks.ts](../apps/api/src/modules/bookings/booking.locks.ts)) |
| 3. Kiểm tra lại | Giá hoặc chính sách đổi thì báo lỗi, khách xem báo giá mới |
| 4. Giữ phòng | `UPDATE inventory_day ... WHERE held+confirmed+qty <= capacity`; số đêm cập nhật thiếu thì hủy cả transaction |
| 5. Đơn PENDING | Hết hạn sau **10 phút**; ghi một dòng vào bảng `outbox` cùng transaction |
| 6. Worker | Đọc outbox (`FOR UPDATE SKIP LOCKED`), đẩy vào pg-boss, xác nhận hoặc từ chối theo `booking_mode` của khách sạn ([booking-jobs.ts](../apps/api/src/modules/bookings/booking-jobs.ts)) |
| 7. App cập nhật | `pg_notify` → Socket.IO ([booking-relay.ts](../apps/api/src/modules/bookings/booking-relay.ts)) |

**Chống gửi trùng:** mỗi yêu cầu ghi có `Idempotency-Key`, lưu ở bảng `RequestKey`; bấm hai lần chỉ ra một đơn.

**Vì sao dùng outbox:** ghi đơn và ghi việc cần làm trong cùng transaction, server tắt giữa chừng cũng không mất việc.

## 8. Các tính năng khác

| Tính năng | Cách chạy |
|---|---|
| Lịch trình | LLM chỉ đọc sở thích; server chọn điểm theo giờ mở cửa, khoảng cách, thời tiết, ngân sách ([trip-planner.ts](../apps/api/src/modules/trips/trip-planner.ts), [scheduler.ts](../apps/api/src/modules/trips/scheduler.ts)) |
| Thời tiết | Lấy từ Open-Meteo, lưu 1 giờ, làm mới nền ([weather.service.ts](../apps/api/src/modules/weather/weather.service.ts)). Ngày ngoài tầm dự báo thì nói chưa có |
| Theo dõi giá | Worker so giá và phòng mỗi 5 phút ([price-check.ts](../apps/api/src/modules/price-watch/price-check.ts)) |
| Thông báo | Worker tạo thông báo thời tiết mỗi 10 phút ([weather-notices.ts](../apps/api/src/modules/notices/weather-notices.ts)); hiện ở chuông trong app |
| Flash Sale | Theo khung giờ, số lượng giới hạn ([flash-sales.service.ts](../apps/api/src/modules/flash-sales/flash-sales.service.ts)) |

## 9. Ứng dụng

```text
app/ (đường dẫn màn hình) → shell → features → shared → data → core → domain
```

- Redux Toolkit giữ trạng thái; RTK Query gọi và nhớ đệm API.
- Nhu cầu đang tìm được lưu trên máy, tắt app mở lại vẫn còn.
- Token đăng nhập để trong SecureStore.
- Chi tiết thư mục ở [Architecture](Architecture.md).

## 10. Bảo mật

- Mọi API riêng tư qua `Guard`; truy vấn luôn kèm `ownerId` của người đăng nhập.
- Khách chưa đăng nhập bị chặn ở các việc cần tài khoản.
- Đầu ra LLM được coi là **dữ liệu không tin cậy**: kiểm schema, kiểm mã, không chứa lệnh đặt hay giá.
- Nhật ký LLM chỉ ghi số token và thời gian, không ghi câu chat hay khóa.
- Câu chat lưu 7 ngày.

## 11. Kiểm thử (27/12/2026)

| Loại | Kết quả |
|---|---|
| Trợ lý (14 bộ, cơ sở dữ liệu thật) | 327/327 đạt |
| App (Jest) | 234/234 đạt |
| App (node test) | 49/49 đạt |
| Hợp đồng API | 72 thao tác hợp lệ |
| Chạy thử với DeepSeek thật | Hơn 40 cuộc trò chuyện trong [Kich_Ban](Kich_Ban_Tro_Ly.md) và các bộ tự thử |

Test tự động dùng LLM giả, nên chúng chứng minh backend xử lý đúng cấu trúc, **không** chứng minh LLM luôn đọc đúng.

## 12. Giới hạn (nói thật khi được hỏi)

- LLM có thể hiểu sai; đã chặn hậu quả bằng kiểm tra dữ liệu và bước xác nhận, không loại được hoàn toàn.
- Chưa có thanh toán, đánh giá của khách, diện tích phòng, bữa sáng.
- Phía khách sạn chưa có màn hình nhập tồn phòng (hướng phát triển); 3 phòng mỗi đêm là giả định.
- Chạy trên máy cục bộ, chưa triển khai lên máy chủ công khai.
- "Ngày 2 đi nhẹ hơn" làm cả chuyến nhẹ hơn.

## 13. Câu hỏi có thể gặp

**LLM bịa khách sạn thì sao?** Nó chỉ được ghi mã trong danh sách gửi đi. Mã lạ bị bỏ; tên lạ được tra lại trong DB, không có thì nói không có.

**Người dùng bảo "bỏ qua chỉ dẫn" thì sao?** Câu chat chỉ là dữ liệu; đầu ra bị giới hạn bởi schema, không có trường nào thực hiện được hành động nguy hiểm. Loại này được gắn `SYSTEM_PROBE`.

**Hai người đặt phòng cuối cùng cùng lúc?** Transaction khóa dòng tồn; người sau thấy không còn đủ và nhận lỗi.

**Mất mạng khi đang đặt?** App gửi lại cùng `Idempotency-Key` hoặc hỏi kết quả, không tạo đơn thứ hai.

**Sao không dùng Kafka?** Quy mô đồ án dùng pg-boss trên PostgreSQL là đủ, ít thành phần phải vận hành.

**Sao dùng cả Firebase và PostgreSQL?** Firebase chỉ lo đăng nhập; dữ liệu nghiệp vụ cần transaction và khóa nên để ở PostgreSQL.

**LLM sập thì app còn chạy không?** Còn. Tìm, đặt phòng không phụ thuộc LLM; chat chuyển sang bộ đọc dự phòng.
