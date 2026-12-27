> 27/12/2026 · Added 81 cafés and vegetarian places from OpenStreetMap (ODbL, 14 cities, only with stated opening hours; no price stated, left empty). Migration 20261227100000_place_drinks: restaurant.drink, nullable prices; a café is never used as a meal. Applied and seeded locally; API suites, mobile sl06/trips 77/77, contracts 72 pass. Open: vegetarian places can fill meals for guests who did not ask. Uncommitted.

> 27/12/2026 · Places now answer food and flower wishes by `tags`, not by words in names (migration 20261227090000_place_themes, applied to the local DB; restaurant.tags added, attraction tags and TripPlace enum gain FLOWERS). All assistant API suites and contracts 72 pass; coffee request checked with live DeepSeek. Uncommitted.

> 27/12/2026 · Assistant now reads every message into one strict structure (`chat-v2`, apps/api/src/modules/assistant/chat/reading.ts) incl. question_valid/invalid_reason; word rules remain only as fallback without a model. Uncommitted. Assistant API suites 327/327, mobile Jest 234/234, contracts 72, live DeepSeek replays checked. About 0.73 USD per 1,000 messages at peak (was about 0.27). Not checked on phone. Defense notes: [Tai_Lieu_Bao_Ve](docs/Tai_Lieu_Bao_Ve.md). Next: owner test on phone.

> 27/12/2026 · Assistant owner fixes on feat/sl06-travel-planner, uncommitted. Distance band in km, comparison from earlier cards incl. room combos, suggested hotels always open. Chat no longer redraws old answers on typing, polling or clock. Mobile Jest 224/224, node 49/49, contracts 72, affected API suites pass. Live DeepSeek replay of the owner sentences pass. Not verified on phone by agent. Model now reads earlier messages of the same conversation (bounded, no prices or ids). Questions about one suggested hotel, taking a wish back, and a separate booking banner for the itinerary hotel added; live replay pass. The current search and its conversation are kept in SecureStore per account and restored after the app is closed, 9 restart tests. A place without hotels is answered as such instead of searching the current city, and ranges such as 10-12/1 are read. Sea view is filtered by the room name. Report PDF built: 82 numbered pages before appendices. Next: owner retest, task split in `docs/BaoCao/misc/phan-cong.tex`.

> **25/12/2026 · SL06 checkpoint · GATE 2 OPEN · FINAL_ACCEPTANCE_HELD**
>
> [Current handoff and known blockers](docs/Gate2-Checkpoint.md) · [Run on Android](docs/Getting-Started.md). Default S15 routing fails E06.01. Action fixture passed offline only on this snapshot. AI and Weather Live remain off. Earlier entries below are historical.

> SL06 · SC01–07 · intent-v4 · base 9295595 · GATE 2 OPEN · FINAL_ACCEPTANCE_HELD · AI Live OFF. Typed Planner, grounded aliases and confirmation tested offline. Lead review before Live retest.

> SL06 · [S15 owner trace](docs/SL06_Owner_Trace.md) · base 238d19f · offline correction · Live STOP · WAITING_FOR_OWNER_REVIEW · GATE 2 OPEN.

> SL06 §104–105 · [Final correction](docs/SL06_Final.md) · [Owner retest](docs/SL06_Final_Retest.md). Runtime 6682e58. Fixture only. GATE 2 OPEN. Group C OWNER_NOT_RUN.

> SL06 §101–102 · fixture only · runtime be1e08d · GATE 2 OPEN. [Correction và R01–13](docs/SL06_Correction.md) · [UI_PARITY](docs/UI_PARITY.md). Thay mapping R01–08 trước đây. AI và Weather Live OFF. Chờ Owner review.

[SL06 §100](docs/SL06.md) · fixture runtime e74c32a · WAITING_FOR_OWNER_REVIEW · E06 PARTIAL · AI Live BLOCKED · Weather OFF · GATE 2 OPEN · SL07 NOT_STARTED. Main 365a1e2 includes Weather Live Admission. Prior entries below are historical.

[Weather Live §98 F01](docs/Weather_Live_Admission.md) · runtime 024e8c5 · mock only, 0 new provider calls · §97 closed · WAITING_FOR_OWNER_REVIEW · integration held · GATE 2 OPEN · SL06 NOT_STARTED.

[Weather Live Admission §97](docs/Weather_Live_Admission.md) · runtime fc0b471 · 1/3 attempts, closed, fixture restored · WAITING_FOR_OWNER_REVIEW · GATE 2 OPEN · SL06 NOT_STARTED. Historical SL05 merged e61b7e5.

[SL05 · §92](docs/SL05_Owner_Correction.md) · runtime 24a1183 · GATE 2 OPEN · WAITING_FOR_OWNER_REVIEW · E05.01–06 PARTIAL · SL06 NOT_STARTED. Owner retest next. Earlier entries historical.

[SL05 · Weather](docs/SL05.md) · GATE 1 CLOSED_WITH_CARRY_OVERS / ANDROID_CORE_ACCEPTED · SL01–04 MERGED_VERIFIED · GATE 2 OPEN · WAITING_FOR_OWNER_REVIEW · SL06 NOT_STARTED. Earlier entries historical.

[GATE 1 · §84 A–D](docs/GATE1_84.md) · fd7048a → e505c21 runtime · WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN · SL05 NOT_STARTED. UAC and technical gate pending. Earlier entries historical.

[SL04 · UX Correction §80–81](docs/SL04_UX.md) · WAITING_FOR_OWNER_REVIEW · E04.01–08 PARTIAL · GATE 1 OPEN · SL05 NOT_STARTED. Previous entries are historical.

[SL04 · Final Correction §78](docs/SL04_Final.md) · F01.1 / F02.1 · WAITING_FOR_OWNER_REVIEW · E04.01–08 PARTIAL · GATE 1 OPEN · SL05 NOT_STARTED. Earlier entries are historical.

[SL04 · Correction F01–F04](docs/SL04_Correction.md) · WAITING_FOR_OWNER_REVIEW · E04.01–08 PARTIAL · GATE 1 OPEN · SL05 NOT_STARTED. Previous entries are historical.

[SL04 · WAITING_FOR_OWNER_REVIEW](docs/SL04.md) · E04.01–08 PARTIAL · GATE 1 OPEN · SL03 MERGED_VERIFIED 0a4a41f · SL05 NOT_STARTED. Previous records are historical.

[SL03 · OWNER_ACCEPTED · 2fbb1a8](docs/SL03_Closeout.md) · E03 PARTIAL · GATE 1 OPEN · SL04 DESIGN_APPROVED / NOT_STARTED. Integration receipt external. Earlier entries are historical.

[SL03 Header & Account · WAITING_FOR_OWNER_REVIEW](docs/SL03_Polish.md) · GATE 1 OPEN · E03 PARTIAL · local fixture only.

[SL03 Owner UX · WAITING_FOR_OWNER_REVIEW](docs/SL03_Owner_UX.md) · GATE 1 OPEN · E03 PARTIAL · Android fixture only. No publication or SL04.

[SL03 Correction · WAITING_FOR_OWNER_REVIEW](docs/SL03_Correction.md) · b0671a0 · GATE 1 OPEN · E03 PARTIAL · iOS BLOCKED. Prior entries are historical. No publication or SL04.

[SL03 · WAITING_FOR_OWNER_REVIEW](docs/SL03.md) · GATE 1 OPEN · E03 PARTIAL · 604883c

Owner approved D01–D06 on merged SL02 base 440af2b. Local review only. Preserve E1–E6. No push, PR, CI, merge or SL04. Earlier entries below are historical.

# SL02 · OWNER_ACCEPTED · GATE 1 OPEN

Owner trực tiếp nghiệm thu Android tại 33488378bfbabae1cbb0576481b140ce5227a45c. E02.01–08 PARTIAL. Tích hợp có điều kiện qua PR từ main 2078100. Xem [báo cáo](docs/SL02.md). Lịch sử bên dưới theo từng mốc. E1–E6 tiếp tục theo tiêu chí gốc. Chờ quyết định riêng cho SL03.

# SL02 · WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN

Correction on 6bd656a. [S04 and S05 evidence](docs/SL02.md). Android 360×800, tsc PASS, Node 19/19, Jest 26/26. Owner retest pending.

# SL02 · WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN

063190945b7884d1b1d269a4c638f9bc9ffe213d · [Owner checklist](docs/SL02.md) · Android fixture 360×800, S05 200%, Node 19, Jest 26, tsc PASS.

# SL02 · WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN

f9783940eccd02da3c66fde581f5a6fcb6e292f0 · [Delta và kiểm thử](docs/SL02.md) · AB/BA PASS. Android NOT_RUN chờ dung lượng cho một lượt nghiệm thu.

# SL02 F03 · WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN

Source 1b3a7cdbd582da3b59bdf6ea5c80ba4b26f4fc7d · [F03](docs/SL02.md) · 22 Jest, 17 Node, tsc PASS. Native NOT_RUN pending disk capacity.

# SL02 correction · WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN

2208499 · F01–F04 · [Results and pending device checks](docs/SL02.md). Runtime NOT_RUN due to disk capacity.

# SL02 · PARTIAL · WAITING_FOR_OWNER_REVIEW · GATE 1 OPEN

a815431cfc39353ac196869bd5ddca83832c4d69 tree 0c4f04526d2021821ee76c2cd4c542bda5ebf965 based on 20781003b00bc5012a8bb3490b96db7da7f3e16d. See [handover](docs/SL02.md) and [evidence](docs/evidence/sl02.json). Android second run verified filter, one-item tray and price dock. AVD and fixture services stopped. Reserve disk before another run. Remaining device and state checks listed in handover. No push or SL03.

## Historical mobile milestone


Base origin/main 2078100 verified PR #1 and Linux 50999113931. Canonical seed, catalog, search and owner-approved no-op CAS. First PostgreSQL run reproduced no-op conflict, seven focused scenarios passed after fix. Backend 9601fc0. Mobile milestone S01–S05, O01–04 and isolated demo seed. Android 360×800 walkthrough observed S01–05 and O01–03, including Back with two selections. Emulator stopped when temporary disk filled during O04. Follow-up dock and filter spacing require new runtime check. No publication.

# SL01 · Identity, shell and context

OWNER_ACCEPTED · INTEGRATION_PENDING / CI_PREPARED. Shared Linux PR workflow prepared on closeout 7e1f771. Verify cost, refs and actual merge-ref run before integration. No CI result implied. GATE 1 OPEN · SL02 NOT_STARTED.

## Historical 7e1f771

OWNER_ACCEPTED · W01–W05 · 3d0c351f7728353ba6bdaa7a3a6d449e1fb7511e · INTEGRATION_PENDING / CI_BLOCKED. Runtime fc489e53414d3f4885cc8e357df8589369b7dc33. Base main 9d9de67bfbe56731cab35056ee7df719e35beaea. Only B05 dispatch exists, restricted to sl00/b05-ios-ci with macOS after Linux. No eligible SL01 run. Budget verification pending. No push, PR, dispatch or merge. Keep demo intact. Recheck owner instructions, refs, costs and eligible current-head CI before integration. GATE 0 CLOSED_WITH_CARRY_OVERS · E1–E6 retained · GATE 1 OPEN · SL02 NOT_STARTED.

[Closeout](docs/SL01.md) · [Evidence](docs/evidence/sl01.json)

## Historical 3d0c351

WAITING_FOR_OWNER_REVIEW · fix/sl01-owner-review from 8ef3f7e. Tested fc489e5. [F01–03 and T07](docs/SL01.md) · [evidence](docs/evidence/sl01.json). 29 targeted passes. Native retest pending after walkthrough. Original feat unchanged with owner npm.cmd delta. No publication. GATE 0 CLOSED_WITH_CARRY_OVERS · E1 BLOCKED · E01 PARTIAL · GATE 1 OPEN · SL02 NOT_STARTED.

## Historical 8ef3f7e

OWNER_REVIEW · correction 01 · feat/sl01-identity-context. JS b772f8e, tests a15a3ee. [Demo and verification](docs/SL01.md) · [correctionRuns](docs/evidence/sl01.json). Android fixture PASS within recorded limits, services stopped. 20 focused tests passed, 112 earlier tests reused. GATE 0 CLOSED_WITH_CARRY_OVERS, E1 BLOCKED, E01.01–06 PARTIAL, GATE 1 OPEN. Await owner before publication. SL02 NOT_STARTED.

## Historical 9536176

Owner accepted RC8 and closed GATE 0 with carry-overs on 2026-12-21. Base main 9d9de67. Local implementation OWNER_REVIEW on feat/sl01-identity-context. [Demo, PR draft and limits](docs/SL01.md) · [Evidence](docs/evidence/sl01.json). Runtime d423913f0c706b6881d070c36c609cec4155804c. Auth Emulator and PostgreSQL passed 8 SL01 scenarios. Mobile 9 state tests, 8 Jest tests and Android fixture smoke passed. Product acceptance remains partial. No push or PR. Stop before SL02. Source 4_TraVi_Implementation_Final_v1.1.zip, 05_Quality/GATE_0.md and 06_Delivery/Implementation_Start_Prompt.md. E1 iOS blocks E01 acceptance. E2–E6 remain assigned to SL06–10. No live calls, CI or publication.

## Historical RC7 snapshot

# TraVi · Repository closeout candidate

**GATE 0 OPEN · SL01 DESIGN_APPROVED / NOT_STARTED.** Owner accepted B05.4 PARTIAL PASS and carry-over E1–E6. All original tests remain required. 70 UAC and 179 UI states are NOT_RUN for product acceptance.

- RC6–RC7 review on RC1–RC5 parent 0fa2828. [Validation and manual scenarios](docs/Agent_Engineering_Standards.md). Fixture guard, contracts and 14 mock tests passed. Fresh-session discovery NOT_RUN. Review exact SHA and tree from external RC7 handoff before any integration.
- Local review branch chore/sl00-repo-closeout. [Closeout report](docs/Repository_Closeout.md) and [history map](docs/SL00_History_Map.csv). Original checkpoint 94b73ca, tested source a9ca956, [run 50774971932](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50774971932). B05 closed with no attempts available.
- [Current acceptance and next gates](docs/SL00_Compatibility.md) · [iOS failures](docs/SL00_iOS_CI.md) · [Release manifest](docs/Release_Manifest.json) · [Historical operation log](#superseded-operation-log).
- Pending owner review of exact candidate and integration method, current billing when available, consolidated Implementation v1.1 and GATE 0. Reconcile live refs and team work before any integration. No automatic push, CI or slice start.

## Superseded operation log

The following original entries are retained for historical references and the Whisper closeout parser. Only the top section is current.

# IE307 · SL00 · GATE 0

**GATE 0 OPEN · Firebase Cloud smoke PASS · Groq v2 7 PASS / 5 FAIL · Diagnostic 7 PASS / 10 FAIL · R2 PASS · SL01 NOT_STARTED.** Nhánh local main chỉ triển khai khởi tạo và kiểm tương thích SL00. Chủ dự án xác nhận GATE 0 sau khi hoàn tất các điều kiện nghiệm thu.

- [SL00 compatibility và kết quả Firebase theo từng ca](docs/SL00_Compatibility.md#firebase-cloud-integration-spike--kết-quả-hiện-hành)
- [Manifest toolchain và Android build](docs/Release_Manifest.json) · [ADR toolchain](docs/ADR-001_SL00_Toolchain.md)
- [Backlog 11 slice](docs/Implementation_Backlog.csv) · [Bảng 70 UAC](docs/UAC_Implementation_Matrix.csv)
- [OpenAPI](packages/contracts/spec/openapi.json) · [UI Final Phase 3](https://www.figma.com/design/8K1dUxi6mLrXEN6pxPFbUC?version-id=2434218251336150015&node-id=1-4)

## Firebase Cloud Integration Spike

| Lớp | Kết quả |
| --- | --- |
| Cấu hình | PASS. Android, iOS và ADC cùng project `travi-mobile-24db8`. Android package và iOS bundle ID giữ `com.travi.ie307`. Ignore rules đã thử và không có file tương ứng được Git theo dõi. |
| Firebase Cloud REST → Admin SDK | PASS 15/15 ở lượt đầy đủ `--with-loopback`. Cả Anonymous và Email/Password đã cấp token. Admin từ chối token sai project, sửa chữ ký và sai định dạng. Refresh và sign-out local qua. Verifier loopback nhận token hợp lệ và từ chối token lỗi. Hai tài khoản test của lượt chạy đầy đủ được Admin xóa. |
| Firebase Auth Emulator | PASS 1/1. Cả Anonymous và Email/Password qua regression. Chế độ Cloud từ chối cấu hình emulator. |
| Android Cloud | PASS build và chữ ký APK x86_64. AVD BLOCKED do thiếu dung lượng ổ C. Cài APK và Firebase native NOT_RUN. Khởi động Metro BLOCKED bởi policy. |
| iOS Cloud | PASS cấu hình Expo, plist và EAS. Build native BLOCKED vì chưa có macOS/Xcode khả dụng. Firebase native NOT_RUN. |

Mã APK Cloud `026115f`, ca loopback `9035bea`. Các kết quả còn chờ và lệnh chạy lại ở [báo cáo SL00](docs/SL00_Compatibility.md). Khóa ADC nằm ngoài repo. Quyền tra cứu và xóa tài khoản test đã được chứng minh bằng thao tác thật.

## Groq Cloud Integration Spike

- Khóa v2 nạp trực tiếp từ file local. Models API trả HTTP 200, đủ ba model, khóa giả đối chứng trả 401. 12 request, gồm 2 metadata và 10 inference/multipart. Models 2/2 PASS, GPT-OSS 3/3 PASS, Qwen 1/4 PASS, Whisper 1/3 PASS.
- Fixture mới 7/7, adapter 3/3, Firebase Emulator 1/1, build và mobile typecheck qua. Groq SDK 1.6.0, model IDs và contract giữ theo baseline. Source tại `3795453`.
- [Ma trận Groq](docs/SL00_Compatibility.md#groq-cloud-integration-spike--kết-quả-hiện-hành) · [Evidence Cloud đã lọc](docs/evidence/sl00-groq-cloud-v2.json). ZDR và Free Plan do anh xác nhận. Header quan sát 100 request/ngày và 7.999 token/phút. Còn review quota, lỗi phân loại/trích xuất/Q&A ảnh và nhận dạng ngày/địa điểm trước khi bật inference cho app.

## Groq Capability Diagnostic Review

- Diagnostic local từ baseline `90e1428`. Giữ evidence v2 7 PASS / 5 FAIL nguyên byte. Vòng review ban đầu phát 0 request Groq. Retest riêng đã được duyệt và có checkpoint bên dưới.
- Ảnh normalize tái tạo khớp SHA-256 payload Cloud; chi tiết ground truth còn rõ. Ba lỗi Qwen nằm sau JSON Schema. Evidence v2 chưa tách được từng điều kiện ở extract/catalog và chưa ghi category thật của ca ngoài miền.
- Hai WAV gốc khớp hash. Chưa có transcript lịch sử để phân biệt lỗi nhận dạng với matcher; offline đã tái hiện lỗi ngày số, substring và phủ định. Bộ sáu câu và cách lưu ở plan.
- [Báo cáo nguyên nhân và đề xuất admission](docs/SL00_Groq_Capability_Diagnostic.md) · [Plan retest và ghi âm](docs/SL00_Groq_Test_Plan.md#diagnostic-retest--kế-hoạch-đã-duyệt). Ngân sách đề xuất tối đa 18 request sau duyệt. Profile, model và contract giữ nguyên.

## Groq Diagnostic Retest và Cloudflare R2

- Groq Cloud diagnostic **7 PASS / 10 FAIL / 0 BLOCKED / 0 NOT_RUN**. Qwen 4/9, Whisper 3/8, người thật 3/6. Đã giữ nguyên evidence 7 PASS / 5 FAIL của v2. [Evidence Groq retest](docs/evidence/sl00-groq-diagnostic-retest.json) · [Phân tích](docs/SL00_Groq_Capability_Diagnostic.md#retest-cloud-đã-thực-hiện-từ-2697ebd)
- **R2 PASS 9/9.** Fixture private ở bucket travi-media-dev đọc ký đúng SHA-256, presigned GET 60 s, S3 anonymous bị từ chối, ownership xác minh trước khi xóa, GET sau đó 404. [Evidence R2](docs/evidence/sl00-r2-integration-spike.json)
- Harness source `e314a32`. Local tests 10/10, adapters 3/3, Firebase Auth Emulator 1/1, build và mobile typecheck PASS. Còn chờ review lỗi REF-BLUR lọt gate, evidenceRef sai ở extract B, giới hạn bộ chấm ngày/số khách, độ lặp và admission quota. Model, billing, IAM, contract, profile và lockfile giữ nguyên.

## Groq Offline Hardening · Recovery

- Checkout local main sạch tại `205076d`, HEAD trùng baseline. Không có thay đổi mới để hợp nhất. Không tìm thấy AGENTS.md trong repo hoặc hai thư mục cha đã kiểm. Đã đối chiếu backlog SL01 NOT_STARTED, runtime profile, schema vision, đặc tả AI, provenance, source harness và tài liệu SL00.
- Đã đọc evidence lịch sử: Groq v2 7 PASS / 5 FAIL; retest 17 request, transport/schema 17/17, nghiệp vụ 7 PASS / 10 FAIL; R2 9/9, CONFIRMED_ABSENT. Regression ghi ở checkpoint trước là lịch sử, chưa chạy lại ở bước recovery.
- Log JSONL của retest còn ở temp là evidence đã lọc. Không có raw transcript trong evidence Git; WP3 sẽ rà đúng vị trí được duyệt và đối chiếu hash audio. Chưa chạy WP1–WP4.
- File thay đổi ở bước này là CHECKPOINT.md. Tiếp theo xây WP1 và chốt fixture/config trước holdout. Approval chỉ offline, 0 request Cloud, GATE 0 OPEN, SL01 NOT_STARTED.

## Groq Offline Hardening · WP1

- Source đã chạy `0d40386`. Quality gate nội bộ và mock domain routing, `quality.test.mjs` 7/7, exit 0. IQ-01 đến IQ-06 PASS trong fixture. Cản fetch/socket trước network; 0 Cloud request.
- V1 tại `6a35151` 6/7 (IQ-04 FAIL; REF-OOS và catalog B bị chặn). Giữ evidence quality v1. V2 freeze trước 2 nguồn mới; holdout mới ảnh rõ 0/2 chặn nhầm, ảnh LOW 0/1 lọt. Coverage `INSUFFICIENT_COVERAGE`.
- File `apps/api/sl00-offline/{image-quality,image-fixtures,vision,quality.test,no-network,schema}.mjs`, config/manifest và evidence v1/v2. Không có dữ liệu private mới. Tiếp theo WP2; approval offline.

## Groq Offline Hardening · WP2

- Source `8173391`; `evidence.test.mjs` 6/6 exit 0. EB-01–EB-07 PASS ở mock, với guard cuối đồng bộ trước công bố; không kiểm authorization thật.
- `evidence.mjs`, `workflow.mjs`, test EB. Raw ref sai giữ FAIL riêng; canonical projection bind đúng nguồn, từ chối stale/owner/scope/multi-image/schema. Catalog mock giữ verifiedDesk=null. Không baseline schema bị sửa.
- Không có blocker kỹ thuật trong WP2; không có review private ở WP2. Tiếp tục WP3, 0 Cloud request và không triển khai product.

## Groq Offline Hardening · WP3

- Source đã chạy `131369c`; scorer `sl00-whisper-scorer/2` 41/41 test synthetic, exit 0. ST-01/02 PASS và mã hóa ngày nghiệp vụ riêng khỏi transcript. ST-03 PASS về tracking 7 ca FAIL lịch sử; ST-04 NOT_RUN do RAW_TRANSCRIPT_UNAVAILABLE; ST-05 PASS.
- File `whisper-scorer.mjs`, `whisper-scorer.test.mjs`, expected manifest và `docs/evidence/sl00-offline-whisper-review.json`. Đã rà 3 log được duyệt, không có trường transcript thô; 6/6 human WAV hash khớp. AUDIO_REVIEW_PENDING; cần anh nghe ghi lại câu/ngày/người thực sự nói ở local, không chia sẻ raw.
- Điểm v2/retest giữ nguyên, không chấm lại bằng câu giả lập. Tiếp tục WP4, 0 Cloud request.

## Groq Offline Hardening · WP4

- Source `d65d3c4`; candidate test 3/3, harness mock 3/3, exit 0. Prompt B gate giữ hash v2, extract/catalog đổi version để dùng provider schema nội bộ không có evidenceRef. Canonical schema và numeric profile giữ nguyên.
- File `candidate.mjs`, `candidate.test.mjs`, `harness.mjs`, evidence prompt-b. REF-BLUR 0 mock dispatch, REF-OOS 1 gate, REF-01 2 mocks. Harness 0 outbound attempt và 0 Cloud request. Chưa chạy candidate Cloud.
- Không có blocker offline ở WP4; chờ duyệt Cloud, điều chỉnh admission và review audio. Tiếp theo regression và báo cáo chốt tại GATE 0 OPEN / SL01 NOT_STARTED.

## Groq Offline Hardening · Bàn giao

- Source hợp nhất đã xác minh `4020090`. Regression 70/70, Firebase Auth Emulator loopback 1/1, build và mobile typecheck exit 0. Tổng AC 17 PASS, ST-04 NOT_RUN. 0 request Cloud.
- [Báo cáo và AC](docs/SL00_Groq_Offline_Hardening.md) · [Evidence regression](docs/evidence/sl00-offline-hardening-regression.json) · [Plan 3 Qwen + 2 Whisper tùy chọn](docs/SL00_Groq_Test_Plan.md#cloud-sau-offline-hardening--chờ-duyệt). Source được test trước commit tài liệu chốt.
- AUDIO_REVIEW_PENDING, RAW_TRANSCRIPT_UNAVAILABLE, INSUFFICIENT_COVERAGE. Cần rà local lời thực nói ở human-02/03/06, review chất lượng ảnh trên corpus có nhãn và duyệt lại đúng fixture nếu muốn gọi Cloud. Không phát sinh retention mới.
- Bảo toàn evidence v2/retest/R2, canonical contract, numeric profile, lockfile và backlog. Dừng tại GATE 0 OPEN · SL01 NOT_STARTED.

## Whisper · Đính chính reference trước Cloud

- Người ghi nghe lại `human-02.wav` và xác nhận nhận phòng **25/06**, năm chưa nêu, cần bàn làm việc. `human-03.wav` và `human-06.wav` được xác nhận đủ dữ kiện theo reference hiện hành.
- Đã đối chiếu hash 3 WAV gốc và `vi-2.wav` với evidence lịch sử. Bản tổng hợp `vi-2.wav` giữ 15/06, chấm riêng với human-02. [Annotation và hash](docs/evidence/sl00-offline-whisper-review.json)
- Giữ kết quả Cloud v2 và retest. `human-02` được đánh dấu `REFERENCE_MISMATCH` vì lần chấm cũ dùng 15/06. Không còn transcript để kết luận ASR hoặc chấm lại.
- Kiểm offline 45/45 (scorer và diagnostic), preflight 8 audio/9 Qwen fixtures PASS, 0 dispatch.
- Cập nhật manifest harness và [Cloud plan](docs/SL00_Groq_Test_Plan.md#cloud-sau-offline-hardening--chờ-duyệt). Phê duyệt Cloud mới vẫn đang chờ. 0 request Cloud. GATE 0 OPEN · SL01 NOT_STARTED.

## Lượt Cloud sau offline hardening

- Khóa ở eba0b12, runner 5cc352f. 3/5 request. 3 Qwen, 0 Whisper. Qwen 3/3 PASS, Whisper 0/2 PASS và 2 NOT_RUN.
- [Khóa input/prompt/schema](docs/evidence/sl00-approved-cloud-lock.json) · [Evidence Cloud mới](docs/evidence/sl00-approved-cloud-run.json) · [Bảng kết quả](docs/SL00_Groq_Offline_Hardening.md#lượt-cloud-được-duyệt-sau-offline-hardening)
- Whisper human-02 và human-03 NOT_RUN vì chưa có thao tác gửi và rà cùng phiên local. Không dùng request dư để gọi ca khác.
- Giữ evidence Cloud lịch sử. Catalog candidate/human-06 ngoài lượt này. GATE 0 OPEN · SL01 NOT_STARTED. Lượt đã kết thúc và không dùng lại ngân sách dư.

## Whisper · Phiên tiếp nối của cùng lượt đã duyệt

- **Đã đóng phiên.** 2 request Whisper. Tổng lượt được duyệt 5/5.
- Giai đoạn offline 0 request Cloud. Lượt Cloud trước 3/3 Qwen PASS, Whisper khi đó NOT_RUN. Catalog candidate và human-06 vẫn chưa kiểm Cloud.
- Đính chính human-03. Người rà báo Whisper nhận “trả” thành “trẻ” theo lời nhớ sau phiên. Giữ FAIL và evidence gốc. Chưa xác định scorer có lỗi hay đang phản ánh việc thiếu dấu hiệu ngày trả phòng. Đính chính dùng 0 request Cloud. [Annotation human-03](docs/evidence/sl00-approved-whisper-human-03-review-annotation.json).
- [Evidence nối tiếp](docs/evidence/sl00-approved-whisper-continuation.json) · [Báo cáo](docs/SL00_Groq_Offline_Hardening.md#kết-quả-phiên-tiếp-nối-whisper). GATE 0 OPEN · SL01 NOT_STARTED.

## Tiếp tục GATE 0

1. Theo dõi [báo cáo Android hiện hành](docs/SL00_Android_Runtime.md) cho phần xác nhận và cleanup còn lại. APK Cloud đã lên AVD, hai probe Firebase native đã chạy và dọn xong.
2. Dùng môi trường macOS/Xcode đã có quyền để dựng iOS Development Client và chạy probe native.
3. Hoàn tất các điều kiện SL00 khác còn chờ trong checklist. PostgreSQL, Prisma, pg-boss, Nest health và Firebase Auth Emulator đã có bằng chứng local. Groq đã xác thực và chạy cả ba model. Review các FAIL diagnostic và corpus có nhãn. R2 fixture private và cleanup đã có bằng chứng Cloud. Native picker, micro, TTS, thông báo, push thật và các mục provider ngoài phạm vi còn chờ theo checklist.

Giữ 70 UAC và 179 trạng thái UI ở mức chưa nghiệm thu implementation/runtime. Chủ dự án duyệt GATE 0 trước SL01.

## Android runtime · Recovery và preflight

- Bắt đầu từ checkout sạch `491ce59`, sau checkpoint Whisper `197aab0`. Đã đối chiếu runbook, verification plan, release manifest và backlog. Giữ đính chính human-03 và lockfile.
- APK Cloud hiện có khớp SHA-256 trong manifest, chữ ký v2 hợp lệ, Android package `com.travi.ie307`, x86_64, target API 36. Không có thay đổi dependency hay cấu hình native mobile từ source APK đến HEAD. Client Firebase và ADC khớp dev project `travi-mobile-24db8`.
- Ổ C trống 11.27 GB trước boot. WHPX hoạt động. Đã khởi động AVD `Travi_Android` ở PID 24412 và thấy `emulator-5554` đang boot. Tiếp theo kiểm Metro, verifier, rồi mở APK và chạy probe.

## Android runtime · Cài APK và mở launcher

- `emulator-5554` boot hoàn tất. Android 16/API 36, model `sdk_gphone64_x86_64`, ABI ưu tiên x86_64. `adb install -r` trả Success với APK Cloud đã đối chiếu. DevLauncherActivity ở foreground theo dumpsys.
- ADB reverse 8081/8090 đã thiết lập. Verifier Cloud PID 9316 lắng nghe 127.0.0.1:8090. POST không mang token trả HTTP 401 và verified=false.
- Lệnh Expo start bị công cụ trả blocked by policy. Đã gửi lệnh mở Metro trực tiếp cho anh. Trạng thái WAITING_FOR_USER. Khi cổng 8081 sẵn sàng, tải màn SL00 qua Development Build. Trong lúc chờ, chuẩn bị probe và kiểm offline.

## Android runtime · Auth và năng lực thiết bị

- Đã bổ sung probe backend ràng buộc Firebase project/UID/provider, kiểm token trước và sau force refresh, counter tạo/xóa và chặn tạo nếu còn cleanup. Auth Emulator fixture regression 1/1, binding 2/2, build API/worker và mobile typecheck qua.
- Đã bổ sung probe camera/picker/preview, record/playback và media cleanup, SecureStore relaunch, TTS stop và notification local có hướng phục hồi theo quyền. Giữ dependencies, lockfile và native app config. Module file system dùng bản đã đi kèm Expo 57.0.34.
- Cloud native và hành vi của probe còn chờ màn SL00. Chưa tạo tài khoản test Cloud, chưa tạo media, sentinel hay notification từ lượt này. Chưa gọi Groq.

### Runtime màn SL00

- Metro do anh mở đã trả packager-status:running ở 127.0.0.1:8081, PID 5700 tại lúc kiểm. Verifier cập nhật theo source `807638a` ở 127.0.0.1:8090, PID 6368. AVD PID 24412, serial `emulator-5554`.
- MainActivity đã tải JavaScript qua Android Development Build Cloud và hiển thị tiêu đề IE307 · Kiểm tương thích SL00, chế độ Cloud và các control mới. Probe verifier từ màn hình trả HTTP 401 đúng khi không mang token. APK native source vẫn `026115f`, JS `807638a`.

### Auth native và probe thiết bị

- Hai ca Firebase Cloud native PASS qua Development Build và verifier `807638a`. Backend đối chiếu project/UID/provider đã xác minh, kiểm token đầu và force refresh. Password đã qua sign-out/re-login; đã đóng phiên client. Tổng tạo 2, xóa 2 qua SDK, không còn yêu cầu cleanup trong hai kết quả. Không suy ra thu hồi token toàn server.
- Ca lỗi thật: bỏ reverse 8090, UI báo không kết nối và hướng kiểm backend/reverse. Khôi phục reverse, probe trả lại HTTP 401 khi thiếu token. Auth Emulator fixture kiểm độc lập 1/1.
- Picker Android chọn/hủy/preview 1536×864. Camera giả lập từ chối quyền đúng, mở Android Settings cấp lại, hủy và preview ảnh chụp 1440×1920. Lỗi cleanup ban đầu do gọi AudioPlayer.replace(null) trên Android đã sửa ở `27c2c40`. Chạy lại cả camera và picker, mỗi lượt dọn 1 file tạm. File ảnh nguồn trên AVD khớp SHA-256 sau thử.
- SecureStore ghi và đọc đúng sentinel, relaunch process 2617 → 6452 đọc đúng, xóa và đọc lại vắng mặt. Notification local từ chối/cấp lại đúng, khay hệ thống hiển thị tiêu đề và nội dung test. Micro denial có hướng Retry. SDK liệt kê 11 giọng TTS tiếng Việt.
- WAITING_FOR_USER cho ghi/phát lại nghe được, nghe TTS và Stop, xác nhận hiển thị thông báo. Giữ AVD và Metro/8081 cùng verifier/8090 đang chạy. Không gọi Groq. GATE 0 OPEN · SL01 NOT_STARTED.

### Android runtime · Điều tra sau xác nhận của anh

- Anh không nghe được playback và TTS lần đầu. AN-08 và AN-11 giữ FAIL. Clip 7,02 s, AAC mono, 91.678 byte, RMS −64,59 dBFS. Mic đã qua cấp lại quyền. Đã dọn clip với nút app và xác minh vắng mặt. AN-09/AN-13 PASS.
- Bản TTS `a8cb120` chọn rõ giọng Việt. Typecheck PASS. Retest Android tạo track, đầu ra Windows có tín hiệu và SDK báo ngừng khi bấm Stop. Chưa có xác nhận anh nghe thấy trên bản chỉnh. Notification còn chờ xác nhận thủ công.
- Giữ Metro và AVD. Tiếp theo xác nhận TTS nghe được sau chỉnh và đối chiếu mức input Windows với clip mới nếu playback vẫn im. 0 request Groq. GATE 0 OPEN · SL01 NOT_STARTED.

### Android runtime · Xác nhận lại mic Windows và TTS

- Anh xác nhận bản TTS đã chỉnh vẫn chưa nghe được. AN-11 giữ FAIL. Hiện chỉ xác minh có tín hiệu đầu ra và trạng thái dừng SDK. Cần thử với Media volume của AVD cao hơn mức đo 5/15.
- Anh xác nhận đoạn kiểm thử input của Windows trước chỉnh rất nhỏ, sau khi anh tăng input thì nghe bình thường. Cache audio trên AVD hiện trống. AN-08 giữ FAIL của lượt Android trước và chờ clip Android mới để kiểm sau đổi mức input.
- AVD và Metro vẫn hoạt động. Giữ evidence lượt trước, không gọi Groq. GATE 0 OPEN · SL01 NOT_STARTED.

- Retest thiết bị sau chỉnh input: clip Android mới 3,23 s, AAC mono 44,1 kHz, 42.124 byte, RMS −44,11 dBFS (+20,49 dB so với clip trước). Android có AudioTrack phát. Media volume AVD đã lên 15/15. Chờ anh xác nhận nghe clip mới và TTS; sau đó dọn clip mới qua app.

### Android runtime · Bàn giao AVD

- AN-01–AN-14 PASS trên `Travi_Android`, Android 16/API 36; giữ giai đoạn đầu không nghe tiếng và retest rè trong evidence. Sau khi anh bật Extended Controls → Microphone → Enable Host Microphone Access, Android ghi nguồn MIC và anh nghe rõ khi phát lại. Clip cuối 6,20 s, 81.424 byte và RMS −17,46 dBFS.
- TTS nghe và dừng được sau khi anh tăng media volume Android lên 15/15. Anh xác nhận thấy thông báo local trong khay. Đã dọn clip và thông báo test rồi xác minh vắng mặt.
- Source checkpoint `50f382f`, typecheck PASS. Đã thu hồi nút thử nguồn nhận diện giọng; diff của app/API/lock so với `a8cb120` rỗng. [Báo cáo AN-01–AN-14](docs/SL00_Android_Runtime.md) · [Evidence](docs/evidence/sl00-android-runtime.json).
- Android vật lý, iOS native, push từ xa, notification background và CI nằm ngoài bằng chứng lượt này. 0 request Groq. GATE 0 OPEN · SL01 NOT_STARTED.

## Expo remote push · WP0

- Checkout sạch `main` tại `6dc772b`. Đã đối chiếu bộ Implementation v1.0, Android runtime và các scope SL00/SL01/SL09. Local notification đã PASS ở đợt Android riêng.
- AVD `emulator-5554`, Android 16/API 36, x86_64, Google Play Services 26.45.31 có PID, mạng Android VALIDATED. Metro 8081 đang chạy qua ADB reverse. Ổ C còn 9,63 GB. Node 24.18.0, pnpm 11.25.0, Java 21.0.10, ADB 37.0.1. EAS CLI chưa có trên PATH.
- APK Cloud `026115f` khớp manifest và chữ ký v2. Manifest/package manager hiện có Expo Firebase Messaging service và POST_NOTIFICATIONS. Package `com.travi.ie307`, Firebase project `travi-mobile-24db8`, sender `405589337206`. Expo UUID thiếu trên app config, FCM V1/IAM/Enhanced security chưa có evidence. Đã yêu cầu anh xác minh metadata hợp lệ, không yêu cầu gửi secret.
- Live BLOCKED ở credential/project/target. Tiếp tục fixture và chuẩn bị probe độc lập. Budget đã dùng registration 0/3, send 0/3, receipt 0/6, Groq 0. GATE 0 OPEN · SL01 NOT_STARTED.

### Expo remote push · WP1

- Đã triển khai màn probe Android trong SL00, dùng SDK đang khóa. Quyền được hỏi khi bấm nút, tạo channel riêng trước khi xin quyền và đăng ký. Kiểm UUID và mode Cloud trước khi gọi Expo. Listener chỉ xử lý fixture UUID, xác minh phiên và phản hồi qua backend local. UI chỉ dự kiến hiện fingerprint.
- Typecheck mobile PASS. Expo SDK 57.0.26 gọi cùng URL đăng ký chính thức, truyền URL rõ để tránh SDK tự bật đăng ký lại token. Giữ flag pushDelivery mặc định false, không sửa lockfile/native config.
- Chưa có Expo UUID hoặc metadata FCM V1/security. Không thử tạo phiên Firebase hay token thật lúc này. WP2 tiếp tục với guard backend, state và fixture. Budget registration 0, send 0, receipt 0, Groq 0.

### Expo remote push · WP2 và admission WP3

- Thêm sender/receipt transport riêng, verifier Firebase loopback 8091, ghép một UID bằng mã local, xác nhận fingerprint trên thiết bị trước khi mở quyền gửi từ terminal. Không có route gửi HTTP. Run ID cố định, journal private ghi reservation và kết quả; resume chỉ receipt. Cap 3 SDK registration, 3 send, 6 receipt, 0 retry send.
- Build, typecheck và test Expo fixture 12/12 PASS, gồm HTTP/item validation, UNKNOWN, quota, delayed receipt, stale owner/target, duplicate race và resume. Test fixture không gọi Expo/FCM. Giữ lockfile/app ID và profile.
- Anh đã xác nhận tài khoản Expo mới `johndanny`. Đã gửi thao tác owner `project:init` cho slug hiện có. Chưa có bằng chứng UUID, credential hoặc xác nhận installation. Budget thực 0 registration, 0 send, 0 receipt, 0 Groq. Tiếp theo ma trận WP4 và regression WP5; chờ cấu hình owner song song.

### Expo remote push · Owner link xác minh

- Anh đã chạy `project:init`. EAS CLI 28.5.0 `project:info` và manifest Metro xác nhận `@johndanny/ie307-compatibility`, UUID `d1fba001-62f1-40a4-ba62-ec4c5d65fa96`. Giữ đúng owner/UUID trong app config. Loại bản khai trùng 4 quyền Android mà CLI đã ghi ra từ plugins và đã có trong APK, cùng object router rỗng do plugin tạo. Package/bundle, plugins và cấu hình native giữ nguyên.
- FCM V1, API enablement, Enhanced push security và target consent còn chờ. Đã gửi link chính xác tới Credentials và Firebase Cloud Messaging. Không tạo credential hay sửa IAM. Budget thực vẫn 0 registration, 0 send, 0 receipt, 0 Groq.

### Expo remote push · Kiểm metadata credential

- Kiểm chỉ đọc bằng phiên EAS CLI đã đăng nhập. Expo trả đúng UUID đã duyệt, project và account push security đều tắt, Android credential records = 0 và chưa có FCM V1 key lúc đọc. Bằng chứng chỉ lưu các trường metadata, không lấy key JSON.
- Anh đã mở đúng Project credentials. Đã gửi hướng dẫn thêm application identifier `com.travi.ie307`, xác minh API V1 trong Firebase và dùng service account riêng trước khi upload FCM V1. Không tự tạo key hoặc đổi IAM. Credential read ghi riêng với budget push. Registration 0, send 0, receipt 0, Groq 0.

### Expo remote push · WP3 / WP4 / WP5

- WP3 BLOCKED trước live. Đã xác minh Expo UUID/owner và security standard bằng metadata chỉ đọc. FCM V1 trống, API/IAM và consent installation còn chờ. Run ID chưa tạo state private; 0/3 SDK registration, 0/3 send, 0/6 receipt, 0 retry, 0 Groq. Không có receipt pending.
- WP4 đã lập ma trận PN-01–17 có 8 PASS từ inspection/fixture/regression và 8 BLOCKED ở credential/live; PN-15 NOT_RUN cho cleanup native. Mở màn SL00 remote push trong AVD, đọc quyền và kiểm báo thiếu UUID trước linkage. Metro manifest sau linkage có đúng UUID. Chưa ghi nhận token, ticket, receipt, device notification hoặc tap live.
- WP5 build/typecheck PASS, test 17/17 và Firebase Auth Emulator 1/1, Metro dev Android export qua sau linkage, SHA-256 bundle `5f20908226ab8f1f518bdc7b0cfec2cbebcf53f34b26fa386cef4889096bc0d2`. Scan marker secret và bảo toàn lock/contract/evidence lịch sử PASS. [Báo cáo](docs/SL00_Expo_Remote_Push.md) · [Evidence](docs/evidence/sl00-expo-push.json) · [Manifest](docs/Release_Manifest.json).
- Tiếp tục khi anh lưu credential FCM V1 cho `com.travi.ie307` thuộc `travi-mobile-24db8`, xác minh API/IAM, rồi xác nhận fingerprint của đúng AVD trên màn probe. Giữ iOS/physical/CI tách riêng. GATE 0 OPEN · SL01 NOT_STARTED.

- Dashboard Expo hiện wizard yêu cầu keystore khi thêm identifier mới (ảnh owner cung cấp). Đã hướng dẫn menu FCM V1 riêng của EAS CLI 28.5.0 để tạo bản ghi Android/gán service account và giữ nguyên chữ ký APK local. Không tạo/upload keystore hay EAS Build.

- 21:26:01 giờ VN / 14:26:01 UTC, kiểm lại metadata chỉ đọc sau khi hướng dẫn wizard. Expo vẫn trả 0 bản ghi Android và chưa có key FCM V1, security vẫn standard. Không có push/receipt/registration request. Chờ thao tác owner.

### Expo remote push · WAITING_FOR_OWNER_SETUP

- Chủ dự án yêu cầu tạm dừng để hoàn tất Expo/EAS/FCM với trợ lý tư vấn. Checkout local `main` sạch tại `1aca3d7` trước khi lưu lần bàn giao này. Màn probe, verifier, test fixture và tài liệu đã commit. Acceptance hiện hành 8 PASS, 8 BLOCKED, 1 NOT_RUN.
- Đã link `@johndanny/ie307-compatibility`. Theo lần kiểm cuối, còn thiếu FCM V1 cho `com.travi.ie307`, chưa xác minh API v1 và IAM của service account FCM trong `travi-mobile-24db8`. Enhanced push security tắt tại thời điểm kiểm. Installation AVD sẽ xác nhận trên màn probe sau khi setup hoàn tất.
- Anh xác minh API v1 và IAM scope, gán key service account FCM đúng project/package và báo xác nhận setup hoàn tất. Giữ key JSON và credential cục bộ. Các bước tham chiếu trong [báo cáo Expo remote push](docs/SL00_Expo_Remote_Push.md#b048-resume-v11).
- 0 registration, 0 send, 0 receipt, 0 retry, 0 Groq; không có state live hay receipt cần resume. Giữ nguyên project, credentials, IAM và chi phí trong thời gian chờ. Chỉ tiếp tục sau khi anh xác nhận, bắt đầu bằng kiểm metadata rồi xác nhận target và chạy L1–L3 theo cap. GATE 0 OPEN · SL01 NOT_STARTED.

### B04.8 resume v1.1 · WP0

- Recovery tại `68960c1`; owner diff xác nhận project mới. Root app.json đã vắng, không cần dọn. Canonical `@johndanny/travi-mobile`, UUID `e2fce4f4-5631-4f26-b287-7805075cbe9b`. Expo config resolved trước/sau có cùng permissions, router object, package và bundle ID. Raw diff chỉ slug và UUID. Metro đã phục vụ manifest canonical.
- Expo metadata đọc riêng xác nhận FCM V1 đã gán đúng package, Firebase project và service account riêng theo v1.1. Project/account Enhanced Push Security đều OFF lúc đọc. Actual Expo subscription và IAM mapping chưa xác minh đọc trực tiếp; FCM API V1 Enabled theo owner. Không dùng FCM JSON cho backend.
- APK Cloud `026115f` hash và chữ ký v2 khớp; Android 16 API 36, x86_64, GMS có tiến trình, Android network VALIDATED. Native config giữ nguyên. Cumulatively 0/3 SDK registration, 0/3 send, 0/6 receipt, 0 retry, 0 Groq; không có journal trước resume. Chờ target consent trước send. GATE 0 OPEN · SL01 NOT_STARTED.

### B04.8 resume · WP1–WP2 và chờ consent

- APK Cloud cũ giữ nguyên chữ ký. Expo dev menu Reload giữ cache config cũ; mở lại server từ Dev Launcher đã làm manifest canonical xuất hiện ngay trong màn SL00. Revocation thử đúng quyền thông báo của package trên AVD, sau đó bấm Đăng ký và quan sát “Chưa cấp quyền. Bấm Bật quyền để thử lại.” Không gọi SDK registration trong ca denied.
- Verifier loopback 8091 PID 17608 và ADB reverse sẵn sàng, run sl00-expo-push-android-avd-v1 đã mở lại từ budget 0. Anh cần cấp lại quyền, tự đăng ký và bấm xác nhận installation. Không ghi pairing code hoặc credential vào Git. WIP tại 2026-12-20T00:12:45.2104743+07:00.
- WP2 build và 13/13 fixture PASS ở `a8c2a68`; test mới xác minh sender không tự lấy Expo session, standard/unknown bỏ bearer và UNAUTHORIZED chặn tiếp. Biến server-only chuẩn EXPO_ACCESS_TOKEN. FCM V1 dùng bởi Expo; backend vẫn xác minh Firebase bằng ADC Auth.

- Ca denied quan sát UI chặn. Khi anh cấp lại, Android trả POST_NOTIFICATIONS granted và channel sl00-push có trước lần SDK đăng ký. Đã ghép Firebase anonymous đúng project với backend. Lần SDK registration đầu thành công; app chỉ hiện fingerprint 0bcce1f1a5f2dc71. Budget 1/3 reg, 0/3 send, 0/6 receipt. Chờ xác nhận installation.

### B04.8 live · L1 send

- Anh xác nhận installation fingerprint `0bcce1f1a5f2dc71` ngay trên AVD, backend ghi confirmed=true. L1 foreground event `2bd2a93e-2f68-4cc3-88b7-b647a1e77874`: Expo HTTP 200 TICKET_ACCEPTED trong 541 ms, ticket digest `52284f589d6f492c`. Sender dùng standard không bearer. Listener và journal xác nhận cùng event; khay không có bản copy của fixture. Receipt chưa đến hạn, epoch UTC ms 1797701380180.
- Used 1/3 reg, 1/3 send, 0/6 receipt, 0 retry, 0 Groq.

### B04.8 live · L2 send

- Launcher foreground, task app #19 không visible và app PID 13811 còn. L2 event `8e9d3f5c-0ff2-453d-b743-ee58a4086032`: Expo HTTP 200 TICKET_ACCEPTED trong 391 ms, ticket digest `b77566e53d24ad6c`. Khay có đúng tiêu đề và nội dung generic. Tap về MainActivity, app báo event khớp pha tap. Receipt đầu đến hạn epoch UTC ms 1797701414632.
- Used 1/3 reg, 2/3 send, 0/6 receipt, 0 retry, 0 Groq.

### B04.8 live · L3 send

- Ngay trước gửi: Recents không còn task app, dumpsys không còn task/activity, pidof rỗng, package stopped=false, Metro running. Không force-stop. L3 event `96066f5c-d0a4-4516-abcd-7c924cf2a658`: Expo HTTP 200 TICKET_ACCEPTED trong 379 ms, ticket digest `b3e21d8fd172973d`. Tray hiện nội dung generic, tap khởi động PID 14487 và MainActivity task #20. Sau hydrate, UI và backend ghi pha initial đúng event.
- Used 1/3 reg, 3/3 send, 0/6 receipt, 0 retry, 0 Groq. First poll UTC epoch ms L1 1797701380180, L2 1797701414632, L3 1797701477306. Hết cap send, chỉ tra receipt.

- Cleanup on-device PASS. App báo xóa phiên/tài khoản Firebase thử và notification fixture, listener chưa xác thực, verifier cleared=true. Khay không còn notification fixture. Mã pairing local dùng một lần đã được xóa. Giữ journal private chỉ để tra các receipt hợp lệ; quyền thông báo đã trở về granted như trước probe.

- 00:18:15 VN / 17:18:15 UTC: đọc metadata subscription của owner account Expo, xác minh Free. Đây là request cấu hình chỉ đọc, không dùng ngân sách gửi và không phát sinh thao tác billing.

- Ảnh IAM owner gửi sau v1.1 xác nhận principal dedicated đúng project Firebase. Cột role hiển thị tiền tố Firebase Cloud Messaging nhưng bị cắt phần sau. Chờ tên role đầy đủ để chốt PN-02; không thao tác chỉnh IAM.

- PN-02 PASS. Hai ảnh IAM từ anh đối chiếu đúng principal FCM dedicated và role đầy đủ Firebase Cloud Messaging API Admin (roles/firebasecloudmessaging.admin). Expo read-only metadata xác minh canonical owner/UUID, credential FCM cùng project, security OFF. Actual auth standard không bearer đã được Expo chấp nhận cả ba send. Không thao tác chỉnh IAM.

- L1 receipt #1 (UTC 2026-12-19T17:29:48.346Z / VN 2026-12-20T00:29:48.346+07:00): PROVIDER_ACCEPTED, HTTP 200, 399 ms, ticket fingerprint 52284f589d6f492c. Budget đã dùng 1/6 receipt; 3/3 send, 0 retry, 0 Groq.

- L2 receipt #1 (UTC 2026-12-19T17:30:21.791Z / VN 2026-12-20T00:30:21.791+07:00): PROVIDER_ACCEPTED, HTTP 200, 334 ms, ticket fingerprint b77566e53d24ad6c. Budget đã dùng 2/6 receipt; 3/3 send, 0 retry, 0 Groq.

- L3 receipt #1 (UTC 2026-12-19T17:31:27.750Z / VN 2026-12-20T00:31:27.750+07:00): PROVIDER_ACCEPTED, HTTP 200, 352 ms, ticket fingerprint b3e21d8fd172973d. Budget đã dùng 3/6 receipt; 3/3 send, 0 retry, 0 Groq.

### B04.8 · WP5 bàn giao v1.1

- 17/17 PN PASS trong phạm vi Android AVD, fixture và inspection. L1 foreground đúng event không duplicate, L2 background tap, L3 cold start từ không task/PID và không force-stop. Cả ba ticket được Expo accepted và ba receipt provider accepted ngay lần đầu. Không suy từ receipt rằng người dùng đã đọc inbox.
- Đã dọn Firebase anonymous test account qua SDK, token/listener và thông báo, xóa pairing file và raw journal; giữ summary đã lọc. Verifier 8091 đã đóng và tháo ADB reverse 8091. Metro/ADB các phần trước giữ nguyên.
- Cumulatively 1/3 SDK registration, 3/3 send, 3/6 receipt, 0 retry, 0 Groq. Free Plan xác minh qua metadata; không có EAS cloud build, đổi IAM/security hoặc phát sinh thao tác billing.
- Regression v1.1: build API/worker, typecheck và 18/18 test (13 Expo fixture, 3 adapter, 2 Firebase binding) chạy đạt. Kế thừa Firebase Auth Emulator 1/1 và bundle phần không đổi từ trước pause. Manifest canonical và JS kiểm lại trên APK đã cài, SHA-256 khớp. Source runtime `a8c2a68`, APK `026115f`; lock/contract và evidence lịch sử giữ nguyên.
- [Báo cáo WP0–WP5](docs/SL00_Expo_Remote_Push.md) · [Evidence](docs/evidence/sl00-expo-push.json) · [Manifest](docs/Release_Manifest.json). Android vật lý, iOS native/APNs và CI không có kết quả mới. GATE 0 OPEN · SL01 NOT_STARTED.

## B05 · WP0 recovery

- Bắt đầu từ `ba6ae8d` sạch. Nhánh local `sl00/b05-ios-ci`. Đã đối chiếu tài liệu B05, source, lockfile, Android 14/14 và B04 PN-01–17. Remote origin là `chibao0404/TraVi-Mobile`, GitHub API trả **visibility public, private=false**, danh sách Git refs trống, default_branch metadata main, 0 workflow và 0 run; tài khoản CLI có quyền push/admin. B05 chỉ phê duyệt lên repo Private. Đã báo chủ dự án. Không push branch/tag, không tự đổi visibility.
- Actions settings read-only: enabled, allow all actions, default token read và không cho Actions approve PR. Chưa cấp budget cho job nào: Linux 0/2, macOS 0/2, 0 provider-live. Khoản included hiện hành chưa đối chiếu được. macOS/Xcode không có tại máy Windows; Docker CLI có nhưng Linux engine daemon chưa chạy.
- Tiếp tục source/workflow, scan toàn history outgoing và regression khả thi tại local. GATE 0 OPEN · SL01 NOT_STARTED.

### B05 · WP0–WP3 · Source chuẩn bị

- GitHub API sau khi anh chỉnh xác nhận remote Private; refs/workflow/run đều trống. Git CLI dùng credential helper đã đăng nhập. Anh xác nhận owner billing hiện tại $0/$18 included compute, 0/2 GB storage, Actions budget $0 và Usage blocked bật. API billing CLI không có scope đọc; số liệu được phân loại owner-confirmed.
- Linux workflow chỉ chạy theo yêu cầu hoặc tag bootstrapping riêng, permissions contents:read và ba action pin full SHA. Ubuntu 24.04, PostgreSQL 18.3 digest baseline, frozen pnpm, contract inventory, emulator và fixture offline. macOS 26 ARM64, Xcode 26.4.1, chỉ sau Linux thành công. Timeout 20/60. Không có job đã submit.
- Probe iOS dev riêng dùng fixture plist cùng bundle, Debug iphonesimulator, Metro + Firebase Auth Emulator loopback, secure sentinel qua process restart; verifier không lưu token, mã/email/UID. Hỗ trợ kiểm TTS callback và trạng thái permission. Media capture, UI chọn/hủy ảnh và notification delivery/tap chưa có automation thực thi. Không tính kiểm static là native.
- Local frozen install offline, build/typecheck, regression 18/18, Auth Emulator và verifier fixture 1/1 mỗi suite. BASH parse, YAML guard và 10 JSON contract/40 operation identifiers kiểm được. Docker Desktop Linux engine đang tắt trên Windows, tác vụ PostgreSQL Linux chờ runner.
- Repo remote chưa có default-branch ref. Đường bootstrap được duyệt chỉ chuẩn bị push tag spike, trước hết không ghi ref nhánh mặc định. Chi phí ước tính cực đại lượt đầu 20 × $0.006 + 60 × $0.062 = $3.84 included. Cap còn Linux 2, macOS 2. GATE 0 OPEN · SL01 NOT_STARTED.

- Admission đã dùng xác nhận owner Private, compute $0/$18, storage 0/2 GB, budget $0 blocked. Tag duy nhất `sl00-b05-ci-v1` đã push vào remote Private và GitHub API xác nhận trỏ `513dd2ddfe75cff5bef95a90011b6f0894250a09`. Không push branch/default. Tại lần đọc ngay sau push chưa thấy run; chờ đối chiếu Actions trước mọi thao tác khác.

- Sau bootstrap tag, GitHub vẫn trả 0 workflow, 0 run và 404 cho refs/heads/main. BLOCKED_DEFAULT_BRANCH_BOOTSTRAP. Đã hỏi anh phê duyệt riêng khởi tạo main với workflow manual-only. Chưa thao tác nhánh mặc định. 0 Linux, 0 macOS, 0 provider live. Local iOS JS fixture export PASS (SHA-256 ở evidence), native chưa chạy.
- [Báo cáo WP0–WP4](docs/SL00_iOS_CI.md) · [Evidence](docs/evidence/sl00-ios-ci.json).

### B05 · Owner duyệt tạo nhánh mặc định

- Anh đã phê duyệt riêng khởi tạo main từ source B05 đã audit và một lượt dispatch thủ công. Repo Private, chưa có nhánh hoặc run trước thao tác. Bỏ trigger push tag khỏi workflow trên main; giữ tag bootstrap lịch sử. Linux bắt buộc đi trước và macOS chỉ chạy sau Linux PASS. Giữ timeout 20/60 và allowance đã xác nhận, không đổi billing hoặc quyền.
- Đã khởi tạo remote main tại 89daebd, workflow ID 462146883 active, 0 run trước dispatch. Reserve lượt manual Linux 1/2, macOS có điều kiện tối đa 1/2, UTC 2026-12-21T06:53:12.1965710Z.

- Dispatch thủ công được GitHub nhận thành run 50746556399 trên main tại 89daebd. [Run](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50746556399). Chưa dispatch thêm. Linux phải đạt trước macOS.

### B05 · Linux 1/2 FAIL · macOS 0/2
- Run 50746556399, job 156593609150, 89daebd. 06:53:17–06:54:34 UTC 2026-12-21, 77 s, estimated $0.012 included. Frozen install passed. TS2305 PrismaClient at apps/api/src/app.ts:4. Generation was scheduled after compilation. Integration skipped. Job 156594184733 skipped by Linux gate.
- Artifact b05-linux-50746556399-1/linux.txt verified, 232-byte archive. No live providers. Fix order before both builds on isolated sl00/b05-ios-ci. GATE 0 OPEN · SL01 NOT_STARTED.
- Clean detached checkout 89daebd reproduced TS2305. Frozen strict-peer install (one npm package absent from local cache), Prisma 7.10.1 generation before compilation, build, mobile typecheck and contracts PASS. Reserve manual Linux 2/2 plus macOS 1/2 only on success on sl00/b05-ios-ci. Estimated cumulative upper bound $3.852 from $18 owner snapshot. Only existing archive 232 bytes.
- Dispatch 50748893317 accepted on sl00/b05-ios-ci a5c52cc, Linux job 156601011490 started 2026-12-21T07:10:12Z. Linux 2/2 allocated. Check this run before any further action. Remote main stays at 89daebd.
- Linux 2/2 PASS 103 s (07:11:55Z), 18 fixtures, 2 Auth Emulator, 3 PostgreSQL/HTTP tests. Verified linux.txt. Total Linux estimate $0.024 included. macOS 1/2 job 156601801311 started 07:11:58Z. No Linux attempts left.

### B05 · WP4 · GATE 0 OPEN · SL01 NOT_STARTED
- [Run 50748893317](https://github.com/chibao0404/TraVi-Mobile/actions/runs/50748893317) on sl00/b05-ios-ci a5c52cc. Linux PASS. macOS job 156601801311 ended 07:41:09Z 2026-12-21 after 1751 s. Debug build and install PASS. First report timed out, exit 1. No native Firebase verdict or relaunch. See docs/SL00_iOS_CI.md and docs/evidence/sl00-ios-ci.json for hashes, AC, artifact mapping and gaps.
- Linux 2/2, macOS 1/2, estimated included $1.884, 1159 bytes archives. Actual billing UNKNOWN. No live providers. Further dispatch blocked by Linux cap and missing causal evidence. Add filtered progress diagnostics before considering a new run. Owner review needed for additional Linux capacity or changed execution path. Main 89daebd still has original Prisma order. No merge.

### B05 final · WP1
- d1054c0 clean, 2 Linux and 1 macOS consumed. Launch URL matches installed dev-launcher helper. Router index gates dev/iOS and two runtime flags. Metro status and loopback from host cannot establish bundle delivery, JS execution or simulator networking. Eager native imports, launcher dialogs, Firebase preconditions, unbounded native calls and report rejection remain hypotheses. No last JS marker in run 50748893317. Owner cap now 3 Linux and 2 macOS.
- WP2 JS and verifier markers, per-probe deadlines and enum-only diagnostics prepared.
- WP3 runner milestones, filtered process and log counts, launch/failure/relaunch thumbnails and partial events before cleanup.
- WP4 frozen install strict, TypeScript build and mobile, contracts 10 JSON/40 operations, 18 fixture and 2 emulator tests including partial timeout event, duplicate and malformed reports PASS. Local interactive Metro denied by policy. Static dev iOS export PASS (standard entry). Manual Linux 3/3 then conditional macOS 2/2 on same SHA. Max incremental $3.84 included, prior $1.884. No other trigger.
- WP5 run 50757465868 candidate 735f53f Linux 156628445252 allocated 3/3. No further dispatch authorized. Follow existing run only.
- Linux PASS 08:10:02–08:11:48 UTC. macOS job 156629339077 started 08:11:51Z on same source, 2/2 allocated.
- WP6 50757465868 macOS 156629339077 failed after 1764 s. Native build/install and runner bundle PASS. LAUNCH_ACCEPTED then process absent twice, zero JS markers, first timeout. Shutdown PASS. See docs/evidence/b05-50757465868/summary.json and docs/SL00_iOS_CI.md. Linux 3/3 macOS 2/2 exhausted. $3.756 estimated cumulative included. No more dispatch. GATE 0 OPEN · SL01 NOT_STARTED. Owner review.

### B05.3 Phase A · WP1
- Local c4fa436 on sl00/b05-ios-ci. Run 50757465868 had 49 s between URL acceptance and first sample. Previous pipe conflated launchctl failure and missing matches. Runner bundle fetch and readiness GET cannot verify app execution. Cause UNCONFIRMED. Offline only.
- WP2 direct native PID gate on first and relaunch, CFBundleExecutable identity and separate observation errors. Offline 11/11 mocks, Bash syntax and 5/5 archived hashes PASS. Native NOT_RUN. No dispatch, providers or push. See docs/SL00_iOS_CI.md. Pending remainder of owner instructions after native startup. GATE 0 OPEN · SL01 NOT_STARTED.
- B05.3 WP1–6 full approval received. Installed Expo launcher supports --initialUrl on simulator. Isolated direct Metro launch, installed plist and ATS checks, local Vision labels, filtered crash categories and source-marked bundle requests prepared. Cap Linux 4, macOS 3, cumulative ceiling $8.
- WP7 frozen strict install, build/mobile, 18 fixtures, 2 emulator, schema guard, 11 PID mocks, timeout, filtered crash mock, screenshot failure plus shutdown trap, YAML and shell validated. Prior URL command took 33 s, direct simctl command bounded at 90 s, PID checks 5 s. No wait_phase increase. Estimated maximum $7.596 cumulative.
- WP8 50765092623 dispatched once for cff23f8. Linux 4/4 allocated, macOS 3/3 conditional. No further dispatch.
- WP9 50765092623 cff23f8 Linux 23/23 PASS 112 s, macOS FAIL 1754 s. PID alive, app bundle and JS screen PASS. Last success phase GET. First failure emulator after 3068 ms, cause unconfirmed. Native auth and relaunch NOT_RUN. See docs/evidence/b05-50765092623/summary.json and docs/SL00_iOS_CI.md. Budget $5.628 estimated cumulative. Linux 4/4 macOS 3/3. No further dispatch. Owner review. GATE 0 OPEN · SL01 NOT_STARTED.

### B05.4 · WP0 final admission
- Recovered f38281c, remote cff23f8. Owner confirmed $0 blocked overage and approved one final dispatch. Dashboard before run $5.63/$18 compute, 0/2 GB storage, $0 billable. History 4 Linux and 3 macOS. Additional maximum $2.230, cumulative $7.858/$8. Only manual standard 10/35 with same-SHA Linux gate.
- PASS frozen strict install, no lock delta, build/mobile, 100 offline tests, 4 emulator and 3 real isolated PostgreSQL tests, contracts 10/40, YAML and Bash, watchdog syntax, no-live inside and outside CLI. Local CLI 16.0.1 AUTH_CONFIG HTTP 200 with signIn and emailPrivacyConfig objects, 106 ms. NOT_RUN new iOS until dispatch. No live provider. GATE 0 OPEN · SL01 DESIGN_APPROVED / NOT_STARTED.
- WP1 FINAL dispatch 50774971932 on a9ca956. No additional workflow permitted. Monitor existing ID only.

### B05.4 · WP2 final closeout · owner review
- Run 50774971932 attempt 1, source a9ca956 on sl00/b05-ios-ci. Linux 156686696276 PASS 25/25 in 101 s. macOS 156687667381 FAIL in 1724 s. Host HTTP 200 ×3, simulator HTTP 200, SDK configuration and first report PASS. SecureStore write/read, TTS, anonymous FAIL. Password BLOCKED. Relaunch NOT_RUN. Simulator shutdown PASS. Root causes UNCONFIRMED.
- Filtered evidence docs/evidence/b05-50774971932/summary.json. Budget estimate $7.438/$8, artifacts 26884 bytes cumulative. Linux 5/5 macOS 4/4. Zero additional attempts, no B05.5. Proposed exceptions E1–E6 in docs/SL00_Compatibility.md pending owner decision and Implementation v1.1 baseline. GATE 0 OPEN · SL01 DESIGN_APPROVED / NOT_STARTED.

### Demo change request · 27/12/2026 · uncommitted on feat/sl06-travel-planner
- Owner requested: inline stored weather (hourly refresh in the demo weather profile), device distance (new dependency expo-location 57.0.24, hotel coordinates now public in the hotel response), full hotel room list (`GET contexts/{id}/hotels/{hotelId}/rooms`, 51 operations), chat applies city/date/guest changes without a confirm step, Trips tab replaces Notifications, demo wording removed, motion polish, 228 extra demo rooms (`seed/demo-detail.ts`, local demo DB only).
- Results: mobile Jest 176/176 and node 47/47, tsc, contracts, offline suite equal to baseline, database and emulator suites PASS. Checked on the Android phone with a rebuilt dev client. Location permission left for the owner to grant; device distance NOT_RUN.
- Trips now work in all 14 cities: `City_Guides.json` and `seed/demo-guides.ts` add 125 sights and 77 restaurants (positions and hours from OpenStreetMap, restaurant prices are estimates, no photos). A city, dates or guests named in chat move the search without a confirm step, also when dates are missing.
- `core/session/native.ts` uses 0.0.0.0 for the Auth Emulator on a USB phone, because the Firebase library rewrites 127.0.0.1 to 10.0.2.2.
- "Đổi khách sạn" offers up to three similar hotels (`trips/similar-hotels.ts`: price, distance, amenities). The hotel changes only when the guest picks one.
- `Criteria.rooms` (optional, 1 to 8) is the exact number of rooms in one hotel. The form sets it, and chat reads "tăng lên 3 phòng", "thêm 1 phòng", "giảm còn 1 phòng" (`chat/room-count.ts`, no model). The assistant shows a combo as one card (`comboCards`), also when no single room fits the group.
- Combos now use a running Flash Sale. One sale per order, and each reduced room takes one place. When too few places are left, the order pays the normal price.
- A trip more than 15 days away says from which day a forecast exists. Forecasts are stored for all 14 cities.
- Checked: database, emulator, offline and mobile suites. A combo quote was opened on the phone. A combo with a sale was checked in tests only.
- Open: several demo hotels have no coordinates, so they show no distance.
- Later the same day: home, hotel and room pages follow the owner's mocks. Place search reads cities, hotels, sights and restaurants from the database. New logo, separate chat frame, smaller start suggestions, faster tab switches, `SalePage` by time slot, upcoming sale prices hidden in the app. "Đi nhanh" and "Nhập chi tiết" removed. Back button higher and further left. Cover photos reach behind the status bar (`shared/ui/Cover.tsx`).
- Smart Notification: migrations `20261227000000_notice_seen` and `20261227010000_smart_notice` (applied to the demo database), `modules/notices`, worker queue `notice.weather`. Notices come only from stored forecasts. The phone schedules them locally. No remote push, no official storm source, no compensation amounts.
- Chat reads "gần thiên nhiên" and "xa trung tâm" from stored positions. Checked on the phone with the live model.
- Positions: 202 guide places compared with their OpenStreetMap objects, none more than 300 m off. The other Đà Lạt points, hotels and restaurants matched by name nearby. Added Malibu Resort, Ninh Kiều Hotel and Thanh Thủy. Now 28 of 42 hotels, 82 of 86 restaurants and 151 of 151 sights have a position.
- Checked: 26 backend suites plus notices and weather-notices, mobile Jest 184/184 and node 47/47, tsc, contracts, offline suite equal to baseline. Notification permission is left for the owner, so delivery on the phone is NOT_RUN.
- Back slides the page in from the left (`Slide`, `shared/ui/turn.ts`). A notice opens its booking, the sale page or the forecast, and Back returns to the tab where it was read. `Notice.weather` added to the contract. Guest limits read per room. Checked on the phone for a booking and the sale. The forecast notice is checked in tests only.
- After registration the app asks for name, phone, cities and room wishes (`/onboarding`, can be skipped). Migration `20261227020000_guest_profile`, `GET/PUT profile`. The owner found budget and party size too sensitive, so `20261227040000_profile_without_budget` drops both. The answers weigh less than real searches and are not sent to the model.
- Saved trips: migration `20261227030000_saved_trip`, `modules/trips/saved-trips.*`, `arrange.ts` (times after the guest reorders), `trip-calendar.ts` (.ics link, random, 10 minutes, hash stored). One step opens in Google Calendar by link. No automatic sync. 64 operations.
- Firebase cloud mode is written (`identity/firebase.ts`, `core/session/native.ts`) but not switched on: it needs the owner's `google-services.json`, Email/Password enabled and a rebuilt app. The service account stays outside the repository. No email verification and no OTP yet.
- All three migrations are applied to the demo database. Checked: every backend suite, saved-trips 8/8, profile 5/5, mobile Jest 194/194, node 47/47, tsc, contracts. Offline suite equal to baseline except one new test. NOT_RUN: onboarding and saved trips on the phone, opening the .ics on a phone, sign-in with the real Firebase project.
- Report `docs/BaoCao` now uses the owner's UIT LaTeX template (`uit-thesis.sty`, same layout as their IE307 seminar). Chapters 1, 2, 5, 16 use case specifications, functional and non-functional requirements are written. ERD, UI conventions, place scoring, 20 business rules, 29 test cases, data dictionary, chapter 4 text and appendices (64 API operations, setup) are written; PDF 78 pages with real phone screenshots, API, database and test output; owner target 80 to 90. Open: work split, acknowledgements, a cited source for travel figures in chapter 1.
- Phone run 27/12/2026 (PLQ110, Android 17) found and fixed: home feed stuck for first visitors (guest session), chat input half covered by the keyboard, unreadable status bar on light pages, clipped send button, cancelled Flash Sale calendar still changing the destination, outdated weather-watch text on saved stays. Mobile Jest 194/194, node 48/48, tsc clean. Backend not re-run after these mobile-only edits.
- Text colour trial on the room page: two options shown to the owner, app keeps the old colours. Backup in [docs/Mau_Chu_Backup.md](docs/Mau_Chu_Backup.md).
- Hotel data replaced on the owner's request (27/12/2026): 299 hotels, 1,123 rooms, 4,565 photos, 55 cities from a folder the owner supplied (source vietgoing.com). `scripts/measure-hotels.mjs` measures the road from the city centre (OSRM, Open-Meteo geocoding), `scripts/import-hotels.mjs` loads it. Photos live in `data/hotels`, outside git, with no reuse licence. Migration `20261227070000_hotel_source` (bed choices, measured road distance). Quoted nights keep their price, null nights are not sold, other nights use the January weekday quote or the listed price. Not from the source: stock of 5, check-in hours, house rules, Flash Sale (8 hotels per window). 30 old hotels deleted, 12 rooms with guest records hidden. Backup `~/.local/share/travi-local/backup/truoc-khach-san-that-20261227.dump`. Report and screenshots are on hold until the owner says so.
- Endless hotel list on the home page (27/12/2026, owner's request): `GET /home` also returns `nextCursor`, `GET /home/suggestions?cursor=` returns the next 8. The order is fixed per visit in the API process for 30 minutes and belongs to one guest; price and stock are read again for each page. The app asks two screens before the end, shows grey cards while waiting, keeps the place on return and unmounts pages far from the screen. Checked on the phone to the last hotel.
- Assistant searches by facilities of the building (pool, gym, parking, spa, beach and others). Migration `20261227080000_hotel_facilities` stores the source page's own list and star class; the server reads the wish from the guest's words, so no model can invent it. Only hotels that list the facility are shown while one has a room. Results stand side by side with the building photo. The steps of an answer show one at a time.
- Start screen with the owner's new mark: `assets/android-splash`, copied by the local config plugin `plugins/android-splash.js`. iOS start screen not changed.
- Paid hotels (27/12/2026, owner's request): up to three, first in the assistant's list, labelled, each must match every wish. `sponsored` is now an array and `sponsored-click` takes `campaignId`. `apps/api/scripts/seed-campaigns.mjs` adds sample campaigns (167 hotels), no hotel paid for them. Fewer than two show when fewer match. A plan's own hotel carries the label when it pays.
- Assistant hotel cards are about 150 dp wide, a tap on the card opens details, Back returns to the chat.
- Prompt cost measured with DeepSeek's own counts: [LLM_Cost](docs/LLM_Cost.md). Fixed lists go first in the prompt. `usage_ledger` recorded bytes before this date and records real tokens now. Money is still 0 there.
- [Handoff, start commands and open work](docs/Handoff_ChatGPT.md).
- Highlights: assistant and home hotel cards show up to 4 and 3 listed facilities with icons. Wi-Fi is no longer a highlight or a reason.
- Flash Sale by name: the hotel search tells the running sale, the date sheet reads that room's calendar, and reduced rooms come first on the hotel page.
- Stay weather: without an open booking the assistant offers the guest's bookings and saved trips to choose from. Outdoor places are refused on days that need an umbrella.
- Photos: the hotel and room photo opens over the whole screen, uncropped, with a cross and a strip of small photos. Seen on Android.
- Notices ask for sound and high priority, and a due notice is no longer cancelled when the app opens. The pop-up is still NOT verified: OxygenOS keeps the app's "Biểu ngữ" setting off, and only the owner may turn it on. Only weather notices leave the app.
- Booking stages: a booking shows a bar (Đã đặt, Xác nhận, Đang ở, Kết thúc) that follows the server clock and the hotel's check-in and check-out hours, with its own text before, during and after the stay. TraVi knows the hours, not whether the guest really arrived.
- A booking keeps its room and hotel name after the room stops being sold. Scope decision by the owner: guests only, no more partner screens.
- Assistant scenarios for the owner's final check: [Kich_Ban_Tro_Ly](docs/Kich_Ban_Tro_Ly.md), run against the live server. They exposed and fixed: the request size was counted in bytes, so big cities fell back to the basic reader (now estimated at two bytes per token, and the owner raised the cap for rooms, trips and weather from 4,096 to 6,144); star class was ignored; "các phòng này" was not compared; groups over 20 were searched with the old number; a comparison made the next question forget the search.
- Search results load the next 20 rooms while the guest scrolls; the "Xem thêm phòng" button is gone.
- Older hotels in the chat stay open to the guest: `Turn.criteria` tells what the answer was searched with, the app switches the search to it (`borrowNeeds`) and puts the current needs back when the conversation goes on (`returnNeeds`). Price and stock are read again. Past dates cannot be opened.
- "Thêm", "khách sạn khác", "còn nữa không" are read by the server (`moreText`), skip every hotel already shown, and the answer tells how many remain. The hotel page lists the hotel's facilities with icons (`Hotel.facilities`).
- Checked 27/12/2026: mobile Jest 219/219 and node 49/49, chat-rooms 20/20, chat-trip 12/12, sl06 suites, sl01, sl02, home, contracts, and the owner's conversation on the live server. Not opened on the phone by the agent.
