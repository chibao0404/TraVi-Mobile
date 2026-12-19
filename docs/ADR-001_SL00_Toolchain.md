# ADR-001 · Toolchain fixture Phase 4

Dùng workspace pnpm theo runbook. Expo SDK 57 chọn React 19.2.3 và React Native 0.86.3 theo bundledNativeModules. Khóa React DOM cùng React cho peer của router. Giữ direct deps và transitives trong package manifests và lockfile.

Tắt postinstall Firebase Web config vì fixture dùng native Firebase và Admin SDK với project demo. Cấu hình Firebase Android tạo cục bộ và nằm ngoài Git. Xác minh auth bằng emulator loopback. Các cờ provider live giữ tắt.

Dùng PostgreSQL 18.3 local, cluster riêng và xác thực SCRAM loopback cho SL00. Giữ reference DDL trong migration Prisma để PostgreSQL bảo toàn CHECK, partial index và search vector. Prisma client phản ánh schema, tài nguyên extension và row locks dùng SQL.

Dùng CocoaPods static frameworks cho React Native Firebase 24.1.1 trên iOS và plist demo theo Expo config. Dự kiến kiểm iOS Simulator qua Auth Emulator. Cấu hình kiểm theo [hướng dẫn đúng phiên bản](https://raw.githubusercontent.com/invertase/react-native-firebase/v24.1.1/docs/index.md). Build Android dùng đường dẫn ngắn ngoài OneDrive theo [hướng dẫn Reanimated](https://docs.swmansion.com/react-native-reanimated/docs/guides/building-on-windows/).
