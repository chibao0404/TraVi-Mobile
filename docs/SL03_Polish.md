# SL03 · Header và tài khoản

WAITING_FOR_OWNER_REVIEW · base 197458debd0a647575477138bd4bdad2f6d0255f. Phạm vi E03.01–06, shell và auth hiện có. Giữ GATE 1 OPEN, E03 PARTIAL, E1–E6. Xem [Component Contract](Component_Contract.md).

## Impeccable manual

Critique trước sửa. Dải header riêng tách thương hiệu khỏi ảnh S01. Khoảng bù DEV làm lệch mép phải. Tại /account, nút Kỳ lưu trú trông như CTA chính, các thông tin phiên, quyền và trợ giúp thiếu phân nhóm. Card ở S03 đã chặn lựa chọn thứ tư nhưng không hiển thị nguyên nhân.

Sau sửa. S01 dùng cùng AppHeader trong hero, S09/S15/S22 theo contentInset. Tắt Tools button trong Expo Dev Menu của AVD, có thể bật lại từ menu. Không thay cấu hình native. S08 giữ route, dùng chữ đầu từ email hiện hành, menu, quyền chỉ đọc và CTA đăng xuất outline danger với ConfirmDialog. Avatar trang trí không đọc lặp email. Không ghi bản sao hồ sơ. S03 chuyển tiếp feedback có sẵn.

Audit Android API 36, 1344 × 2992, APK fixture. Quan sát tại 100% và 200% trên bốn tab, S08 và dialog. Header đúng hai lề, không đè status bar. Chữ dài xuống dòng và cuộn đến nút cuối được. Vùng chạm tối thiểu 48 dp theo style. Màu, ảnh và icon local hiện có. Không thêm request. Chưa đo hiệu năng, TalkBack, toàn bộ độ tương phản ảnh hoặc máy thật. Trạng thái quyền trên AVD là chưa kiểm tra. Thao tác mô phỏng không đổi quyền hệ thống.

## Kiểm chứng

- RED hai regression S03 và S08 trên base. Trong quá trình sửa, typecheck phát hiện tham chiếu style cũ. Test avatar sau đó cần includeHiddenElements cho chữ trang trí. Đã kiểm tra riêng chữ hiển thị và việc ẩn khỏi cây trợ năng.
- Fresh PASS. TypeScript mobile --noEmit. Node --test apps/mobile/sl01.test.mjs apps/mobile/sl02.test.mjs đạt 26/26. Jest từ apps/mobile với jest.sl01.cjs --runInBand --silent --testRegex 'component.test.tsx$|native.test.ts$' đạt 45/45. S03 mock bốn phòng cùng khách sạn kiểm cảnh báo tại card, giữ ba lựa chọn và gỡ cảnh báo khi bỏ chọn.
- Fresh Android. Guest → S08 → đăng ký fixture → S08, cài đặt mô phỏng, yêu cầu đăng xuất rồi hủy, menu sang S09, thử chữ lớn, tìm và lưu một phòng. Đã khôi phục font 1.0. Chỉ thay đổi Metro và app fixture, giữ PostgreSQL, API và Auth Emulator.
- NOT_RUN trên AVD cho chọn phòng thứ tư vì kỳ mẫu trả hai phòng, xác nhận đăng xuất thật để giữ phiên demo và quyền denied/allowed. Nhánh đồng ý đăng xuất được kiểm bằng mock. Không chạy lại backend, iOS hoặc CI. Bằng chứng vòng cũ thuộc [197458d](SL03_Owner_UX.md).

## Retest nhanh

1. Từ S01 xem logo và pill trên ảnh. Chuyển Trợ lý, Kỳ lưu trú, Thông báo, so hai mép.
2. Từ Thông báo vào Tài khoản. Kiểm tra email và trạng thái, chạm Cài đặt thông báo, xem thông báo mô phỏng. Bấm Đăng xuất rồi Ở lại. Back về Thông báo.
3. Vào Tài khoản → Kỳ lưu trú của tôi để xem kỳ demo. Đăng xuất thật sau cùng nếu cần. Để quay lại dùng tài khoản thử nghiệm mới. Không dùng thông tin thật.
