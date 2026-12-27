# E2E tự động trên máy Android thật

Bốn kịch bản Maestro chạy trên app đã cài, máy chủ thật và cơ sở dữ liệu demo:

- `01-dang-nhap.yaml` · đăng nhập và thấy đúng tài khoản
- `02-tim-khach-san.yaml` · tìm khách sạn theo tên, gõ sai chính tả nhẹ, thấy loại giường và giá
- `03-dat-phong.yaml` · bấm Đặt ngay, dừng ở bước xác nhận
- `04-tro-ly.yaml` · nhờ Trợ lý lên lịch trình 3 ngày 2 đêm

Chạy API, worker, Auth Emulator và Metro trước theo `docs/Local_Runbook.md`. Rồi chạy:

```bash
maestro test -e EMAIL=<tài khoản thử> -e PASSWORD=<mật khẩu thử> apps/mobile/e2e
```

Không ghi mật khẩu vào tệp. `03-dat-phong.yaml` không bấm xác nhận nên không tạo đơn.
