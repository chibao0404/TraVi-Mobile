# SL03 Correction · F01–F06

**WAITING_FOR_OWNER_REVIEW** · GATE 1 OPEN · E03.01–06 PARTIAL

Base bfaf40a1721baee7ed8af664acf48e2280897601 trên feat/sl03-saved-stay-context. Giữ nguyên D01–D06, schema, API contract, seed, dependency và native. Không mở SL04. Bản [SL03 ban đầu](SL03.md) là lịch sử. Không quy ảnh cũ cho source mới.

## Kiểm tra lại trên máy

Dùng [ba lệnh fixture](SL03.md#owner-retest-trên-android) trong worktree tv03. Dùng thư mục TEMP riêng cho Metro, cấu hình tắt verifyDepsBeforeRun trước khi chạy API. Không cài dependency trên junction. Dùng ngày seed +4 đến +6, hai khách và tài khoản thử nghiệm cục bộ.

1. Guest tìm Đà Lạt, chọn phòng, đăng ký. O06 phải chờ xác nhận. Nếu kết quả đã đổi hoặc ứng viên biến mất, tìm lại. Sau ACK mở /stays/[id]. So sánh tên phòng, ngày và số khách.
2. Khi kết quả ghi chưa xác định, đóng O06 và mở lại. Yêu cầu cũ phải hiện nguyên tên và danh sách phòng, không cho sửa rồi gửi như yêu cầu mới. Chỉ nút Gửi lại yêu cầu cũ mới phát lại. Không tự gửi khi có mạng. Test Port mô phỏng mất ACK sau gửi và so sánh cả key lẫn payload. Không tắt mạng trước khi mở O06 để giả lập mất ACK sau commit.
3. Mở /stays/[id]/edit, chạm khoảng ngày để mở O01, thử xóa ngày và thử ngân sách không hợp lệ. Lưu hợp lệ phải về chi tiết có cờ kiểm tra lại. Khi có xung đột, kiểm tra hai bản, thử bỏ nháp hoặc chọn tiếp tục sửa rồi mới lưu lại.
4. Từ chi tiết, tìm lại rồi mở trợ lý. Thay đổi ngân sách và kiểm tra form. Chỉ chọn Bắt đầu nhu cầu mới khi muốn rời ngữ cảnh kỳ đang dùng.
5. Khi S09 đã tải, tắt mạng AVD, tải lại, mở chi tiết. Kiểm tra tên phòng, mốc cache và nút ngoại tuyến. Giữ nháp, bật mạng rồi kiểm tra server chưa đổi. Logout và đổi tài khoản, không được xem lại cache hoặc nháp cũ.
6. Xóa có xác nhận, mở lại link cũ. Link không tồn tại và link của người khác không được tiết lộ snapshot. S09 phản ánh kết quả mới. Không có luồng booking thật.

## Kết quả

88/88 test tự động, gồm Node mobile 26, Jest 35 và PostgreSQL, NestJS, Firebase Auth Emulator 27. TypeScript mobile đạt. Audit source 345 file tracked, 578 blob lịch sử, không có finding theo bộ quy tắc repo.

## Bản đồ source và regression

| Finding | Thay đổi | Phép kiểm tra |
|---|---|---|
| F01 | sl01/session.ts và native.ts tuần tự hóa ghi, kiểm UID và generation, lập chỉ mục nháp, xóa cache và recovery. RTK reset khi clear. | Logout, ghi trễ, UID mới, lỗi token transport, 401, 403. |
| F02 | Session.submitStay và Review giữ yêu cầu trong SecureStore trước khi gửi. selectedPage kiểm revision, result set và cursor. | Khởi tạo lại Session, từ chối payload khác, chỉ replay theo yêu cầu, chọn phòng trang 2. |
| F03 | Session.sync kế thừa scope, Explore có thao tác bắt đầu mới, S11 giữ nháp theo revision và tải lại sau CAS. | Sync giữ stayId, CAS song song, không tự ghi đè, chọn bỏ nháp sau VERSION_STALE. |
| F04 | S11 dùng Sheet dates của SL02, ngân sách có lỗi tại trường. Chi tiết dùng cache tên phòng và thời điểm lưu riêng. | So sánh ảnh trước và sau, test mất mạng. |
| F05 | app/stays/[id]/index.tsx và edit.tsx, sl03/api.ts lưu cache RTK theo UID và generation. Vô hiệu hóa Stay(id/LIST) sau mutation, tải mới khi mở. | NOT_FOUND, FORBIDDEN, không fallback private cache, refresh danh sách. |
| F06 | apps/api/sl02.test.mjs dùng PostgreSQL tạm, collision outbox thật để ép rollback. apps/api/src/stays.ts giới hạn suppress. | 1–3 phòng, sai owner, hết hạn, no-op, hai PATCH cùng revision, tồn kho, booking CANCELLED, watch, READY, inbox đã phát, replay xóa. |

## Lịch sử kiểm thử

- Bốn test đỏ trên bfaf40a cho purge khi logout, auth failure, ACK chưa xác định và scope mất khi sync. Test integration mới phát hiện suppressedAt của inbox đã phát bị thay đổi. Giữ nguyên bản ghi đã phát sau sửa.
- Khi thêm Port storage, mock HTTP cũ thiếu load/save. Đã cập nhật mock. Jest ban đầu lỗi mock factory và NOT_FOUND, sau đó chỉnh lại đường phục hồi. Dọn cache RTK sau test. Cảnh báo Animated act từ SL01 vẫn còn.
- Phân biệt test có kiểm soát và bằng chứng runtime. Mất ACK, đổi UID trong lúc ghi, stale CAS, booking, outbox và các ca lỗi trên server dùng test tự động. Không khẳng định đã tái tạo tất cả trên Android.

## Bằng chứng trước và sau

Source cuối b0671a024503b7bc6d8099a2b1895f2c61321417, tree 4116268ba06309bbdae4cd5acff746022a795ab7. Commit sau đó chỉ ghi tài liệu và bằng chứng. [Manifest từng ảnh và SHA256](evidence/sl03-correction/verification.json).

| Hành trình | Trước | Sau |
|---|---|---|
| O06 | [Tên và input thay đổi được](evidence/sl03/O06.png) | [3 phòng](evidence/sl03-correction/final-O06.png) → [lỗi mạng](evidence/sl03-correction/final-no-ack.png) → [mở lại chỉ gửi yêu cầu cũ](evidence/sl03-correction/final-replay.png) → [ACK](evidence/sl03-correction/final-S10.png) |
| S11 | [Ngày nhập thô](evidence/sl03/S11-polish.png) | [Nút khoảng ngày](evidence/sl03-correction/final-S11.png) → [O01](evidence/sl03-correction/final-O01.png) → [ngày mới và recheck](evidence/sl03-correction/final-recheck.png) |
| S09 | [Lỗi transport trong bản 990b414](evidence/sl03-correction/S09-offline-before.png) | [Một kỳ sau replay](evidence/sl03-correction/final-S09.png) · [Đọc cache](evidence/sl03-correction/final-S09-offline.png) |
| S10 | [Hai thông báo offline ở d7561fd](evidence/sl03-correction/S10-offline.png) | [Một mốc cache và đủ 3 tên phòng](evidence/sl03-correction/final-S10-offline.png) |
| Ngân sách | [Lỗi chung](evidence/sl03-correction/S11-error.png) | [Thông báo giới hạn](evidence/sl03-correction/budget-final.png) |
| Trợ lý | [Tìm lại](evidence/sl03-correction/final-results.png) | [Form còn liên kết](evidence/sl03-correction/final-context.png) · [Ngân sách trên trợ lý](evidence/sl03-correction/final-chat.png) |
| Nháp | [Sửa offline](evidence/sl03-correction/final-S11-offline.png) | [Server giữ 1.200.000 ₫](evidence/sl03-correction/final-reconnect.png) · [Nháp 1.200.007 ₫](evidence/sl03-correction/final-draft.png) |
| Quyền truy cập | [Xác nhận xóa](evidence/sl03-correction/final-O07.png) | [Danh sách trống](evidence/sl03-correction/final-empty.png) · [Link sửa không tồn tại](evidence/sl03-correction/final-invalid-link.png) · [Sau logout](evidence/sl03-correction/final-logout.png) |

## Điều kiện QA và giới hạn

- Android 36 AVD Travi_Android read-only, 1080×2400 px ở 480 dpi, 360×800 dp, font_scale 1.0, APK fixture tv01. Seed 22/12/2026. Dùng Metro cục bộ và một tiến trình API 17932 từ 990b414. Git diff apps/api giữa 990b414 và b0671a0 rỗng, hash dist/stays.js không đổi. Không dùng API của candidate trước. Các ảnh final-* từ Metro b0671a0. Ảnh guest từ 990b414.
- Trên AVD đã ngắt mạng sau khi mở O06, trước khi bấm lưu. Đây là lỗi truyền tải. Mất phản hồi sau commit được kiểm bằng hai phép kiểm riêng, Port làm rơi phản hồi và HTTP gửi lại cùng key sau commit. Không giả định lần gửi đầu trên AVD đã đến server.
- Impeccable manual, Assessment A và Diagnostic Scan 1–5. Đã kiểm tra hierarchy, khả năng nhận biết CTA bị khóa, khoảng cách, thông báo cạnh trường, focus, render và Back. Áp dụng nút ngày O01 thay cho hai ô text, bỏ thông báo offline lặp. Không chạy detector, không có điểm audit tự động. Chưa đo đầy đủ tương phản, TalkBack, 200%, iOS, máy thật hay cold start hết hạn token ở bản correction. E1–E6 giữ nguyên.
- Mạng chập chờn khi chưa từng tải được tên phòng có thể chỉ có nhãn thay thế. SecureStore không hỗ trợ liệt kê tùy ý. Đã xóa nháp từ index mới và ID trong cache cũ. Nháp mồ côi từ bản cũ nếu mất cả cache lẫn ID không thể dò ngược. Không truy xuất nháp khác UID.
- Cảnh báo môi trường gồm Expo thiếu tệp cấu hình cloud ở worktree fixture, pg deprecation, cảnh báo Jest Animated act của SL01. Việc dừng API sau QA làm wrapper trả 1, PostgreSQL và Emulator đã dừng. Kết quả integration riêng dựa trên exit code của bộ test, không dựa trên lệnh dừng.
- Skill dự án đã ghim ở 3f7d593. Không thay dependencies, không chạy provider, CI, EAS, push, PR hay merge. Chờ owner review.
