# TraVi Mobile · IE307

Triển khai Phase 4 dựa trên PRD v1.2, stack Phase 2 và UI Final Phase 3. Trạng thái, bằng chứng và các blocker nằm tại [checkpoint hiện hành](CHECKPOINT.md).

- [OpenAPI v1](packages/contracts/spec/openapi.json) và [runtime profile](packages/contracts/spec/runtime_profile.json)
- [Backlog theo slice](docs/Implementation_Backlog.csv) và [70 UAC](docs/UAC_Implementation_Matrix.csv)
- [Token v1.2](packages/design-tokens/Design_Tokens.v1.2.json), [asset provenance](packages/design-tokens/Asset_Provenance.csv) và [seed mô phỏng](packages/test-fixtures/data/Seed_Data.json)

## Chạy kiểm SL00

Yêu cầu Node 24 và pnpm 11.25.0. Native development build dùng toolchain Expo và Android SDK/Xcode tương ứng. Tham số và các version trực tiếp xem `package.json` cùng lockfile.

```powershell
pnpm install --frozen-lockfile --strict-peer-dependencies
./scripts/sl00-postgres.ps1
node --test apps/server/sl00.adapters.test.mjs
```

Auth Emulator chạy cục bộ với project `demo-ie307-sl00`.

```powershell
npx --yes --package firebase-tools@16.0.1 firebase emulators:start --only auth --project demo-ie307-sl00 --config scripts/firebase-emulator.json
```

Trong terminal khác, đặt `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` để chạy `node --test apps/server/sl00.firebase.test.mjs`. Chuẩn bị Android config giả lập bằng `node scripts/prepare-android-fixture.mjs`. Với Android Emulator, `EXPO_PUBLIC_FIREBASE_EMULATOR_URL=http://10.0.2.2:9099` bật nút probe. Dùng `pnpm --filter @ie307/mobile-compatibility exec expo run:android` để build tại máy có SDK.

Màn Compatibility phục vụ SL00. Flags inference, dự báo live và push mặc định tắt trong fixture profile.
