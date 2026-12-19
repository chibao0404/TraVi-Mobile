# SL00 · Groq Offline Hardening

**GATE 0 OPEN · SL01 NOT_STARTED · 0 request Cloud.** Bắt đầu từ checkout local sạch `205076d`. HEAD lúc recovery trùng commit báo cáo. Không có thay đổi mới cần hợp nhất. Không thấy AGENTS.md trong repo hoặc các thư mục cha đã kiểm. Các checkpoint được commit sau recovery và từng WP. Kết quả dưới đây chỉ áp dụng cho harness diagnostic và dữ liệu fixture.

## Điểm xuất phát và giới hạn

Đã đọc đặc tả AI, runtime profile, schemas, harness nguồn `e314a32`, provenance, ma trận, test plan và evidence. Groq v2 7 PASS/5 FAIL, retest 7 PASS/10 FAIL với 17 request, R2 9/9 và cleanup xác nhận vắng mặt đều là evidence lịch sử tại các file nguyên bản. Chỉ đối chiếu record đã lọc với source. Không chạy lại các cloud spike. Giữ nguyên model IDs, provider, lockfile, canonical schema, numeric profile, billing, IAM và Data Controls. Không tích hợp production.

## WP1 · Quality gate ảnh

Sharp kiểm bytes, MIME theo decoder, cấu trúc ảnh đơn, pixel limit và lỗi decode. Normalize theo đường cũ bằng auto-orient, fit ≤1536 px và JPEG quality 78. Đánh giá grayscale cạnh dài ≤256 px, không phóng ảnh. Tính Laplacian 4 láng giềng, dùng variance và tỉ lệ năng lượng trước/sau Gaussian sigma 1 bằng `sum(L²)/(sum(L_blurred²)+n)`. Hỗ trợ không gian là phần tile 8×8 có RMS Laplacian ≥4. Resolution thấp trả UNCERTAIN. Chỉ PASS khi đủ độ phân giải, năng lượng chi tiết, tỉ lệ đa tỉ lệ và tile support. Chỉ REJECT chất lượng khi variance và độ phủ cùng rất thấp. Decode/format/limit trả reason riêng. Quality PASS chỉ cho phép xét tiếp domain. Domain fixture từ chối uncertainty, safety flags và intent sai.

V1 tại `6a35151` dùng variance tuyệt đối nên chặn nhầm REF-OOS và IMG-B-01. IQ-04 FAIL, **2/3 ảnh rõ holdout v1 bị chặn**, LOW lọt 0/1. V2 tại `0d40386` thay điều kiện bằng kết hợp variance ≥200, ratio ≥6,75 và ≥75% tile. Ratio được chọn giữa tín hiệu ảnh rõ và biến thể Gaussian nhẹ trên nhóm calibration, không chọn lại ngưỡng sau holdout v2. Tín hiệu tuyệt đối và tile giúp ngăn đoán từ một tỉ lệ, nhất là ảnh phẳng hoặc ảnh rất nhỏ. Phần v1 đã xem chỉ dùng đối chiếu, không tính là holdout độc lập lần hai.

| Lượt v2 | LOW lọt PASS | CLEAR bị chặn | BORDERLINE giữ UNCERTAIN |
| --- | ---: | ---: | ---: |
| Calibration | 0/3 | 0/2 | 1/1 |
| Holdout v1 đã xem | 0/1 | 0/3 | 1/1 |
| Holdout v2 · hai nguồn mới | 0/1 | 0/2 | — |

Manifest khóa nhãn theo nguồn ảnh. Evidence ghi SHA-256 nguồn và bytes biến thể Gaussian/downscale tạo trong memory, cùng reason và số đo từng ca. REF-INJECTION rõ về kỹ thuật, chữ trong ảnh cần chặn ở lớp domain/safety. Ảnh ít texture, noise hoặc resize có thể làm chỉ số không ổn định. Hai nguồn holdout mới không đủ đánh giá tổng quát. Ghi `INSUFFICIENT_COVERAGE`. [Manifest](../apps/api/sl00-offline/fixtures/image-manifest.json) · [Counterexample v1](evidence/sl00-offline-quality-v1.json) · [Evidence v2](evidence/sl00-offline-quality-v2.json)

## WP2 · Binding evidence phía backend

`workflow.mjs` chạy mock từ decode/quality đến domain, extract và canonical validation. Trước async call lưu snapshot bất biến của request ID, generation, image ID/version/hash, context revision, owner/scope và backend evidenceRef. Context được mock cung cấp theo trạng thái đã xác minh, kiểm lại trước từng dispatch và đồng bộ ngay sát biên công bố. Một ảnh mỗi request. Response ID thuộc transport envelope kiểm riêng, model không chỉ định request/owner. Không áp projection nếu ảnh, revision, quyền hoặc trạng thái hủy/thay thế đổi.

Adapter legacy giữ raw schema pass/fail và raw ref pass/fail riêng. Mock ref sai vẫn giữ raw FAIL. Canonical projection dùng reference từ binding nếu observation hợp lệ. Bản provider schema nội bộ bỏ yêu cầu model sinh ref, vẫn strict với attribute/state. Canonical giữ evidenceRef bắt buộc. Observation trùng hoặc mâu thuẫn, sai schema hay ngoài allowlist bị loại. IMG-B-01 giữ `verifiedDesk=null` khi desk là UNCERTAIN hoặc VISIBLE. Fixture không thay cho bằng chứng authorization production. [Adapter](../apps/api/sl00-offline/evidence.mjs) · [Test](../apps/api/sl00-offline/evidence.test.mjs)

## WP3 · Whisper scorer và chứng cứ

Scorer deterministic `sl00-whisper-scorer/2` xử lý dạng ngày tương đương, biên số, hai mốc nhận/trả, group khách, sửa lời và bốn mức yêu cầu tiện nghi. Tên địa danh chuẩn hóa NFC/hoa thường/dấu nối. Chuỗi chỉ trùng sau bỏ dấu là AMBIGUOUS. Giữ năm thiếu. 31/02 được ghi là dữ kiện nghe trong transcript giả lập với calendar INVALID, không gán lỗi ASR. `Không cần bàn làm việc` là NOT_REQUIRED, khác EXCLUDED. 41 đối chứng đã khóa expected, gồm test âm tính cho ngày/số khách/phủ định. Scorer cũ giữ nguyên.

Rà ba JSONL local được duyệt, đối chiếu evidence Git và hash 6/6 WAV người thật. Không có raw transcript trong các log đó. Ca FAIL lịch sử được ghi từng row trong evidence với expected, scorer cũ, scorer mới NOT_RUN và cause UNDETERMINED. Không suy transcript thật bằng câu giả lập và không chấm lại các con số 7/17, 3/6 hoặc 12/16. Công cụ phiên này chưa nghe độc lập audio, nên `AUDIO_REVIEW_PENDING`. Anh có thể rà local các mốc ngày của `human-02`, `human-03`, số khách của `human-06`, và so câu thực nói với plan. Ghi nhận dữ kiện tối thiểu, không gửi transcript thô. Nếu không có transcript Whisper cũ, nghe lại chỉ xác nhận phía audio/reference. Không kéo dài thời hạn lưu. [Expected synthetic](../apps/api/sl00-offline/fixtures/whisper-cases.json) · [Review 7 ca lịch sử](evidence/sl00-offline-whisper-review.json)

**Cập nhật sau khi người ghi nghe lại.** Reference `human-02.wav` là 25/06, năm chưa nêu, cần bàn làm việc. `human-03.wav` và `human-06.wav` giữ reference trước đó. SHA-256 của cả ba bản gốc đã đối chiếu và khớp. `vi-2.wav` vẫn là bản tổng hợp 15/06 và được chấm riêng. Kết quả Cloud lịch sử được giữ, với annotation `REFERENCE_MISMATCH` ở human-02. ST-04 vẫn NOT_RUN do thiếu transcript cũ. [Chi tiết annotation](evidence/sl00-offline-whisper-review.json)

## WP4 · Prompt B và thiết kế quota

`qwen-gate-b/1` giữ nguyên wording/hash của retest. `qwen-extract-b-bound/1` và `qwen-catalog-b-bound/1` đổi wording và dùng `sl00_vision_observations_v1`. Contract test xác nhận đúng model, một JPEG, strict JSON, streaming tắt, không tools, cap 256/768/512, sai schema bị loại. Harness chỉ nhận `--fixtures`, không đọc credentials. REF-BLUR 0 mock dispatch, REF-OOS 1, REF-01 2. Phiên bản schema/prompt và hash nằm trong evidence. Kết quả Cloud cũ gắn với bản cũ. Candidate Cloud NOT_RUN. [Candidate evidence](evidence/sl00-offline-prompt-b.json)

Mapping dự kiến gồm SL06 / E06.01–13 xử lý quality/scope/schema/evidence và admission backend. SL07 / E07.01–07 xử lý voice workflow và benchmark STT. SL08 / E07.08–15 tích hợp lại image workflows/vision gate. Đếm từng provider attempt kể cả repair/retry, bucket dùng chung tổ chức/project và bucket theo model nếu xác định được, đồng thời giữ giới hạn user/session. Reserve token/audio trước dispatch, dùng deadline hiện hành và xử lý unknown usage bảo thủ (không hoàn budget lúc timeout trước đối soát). Đây là ghi chú, chưa xây scheduler hay đổi profile. [Backlog](Implementation_Backlog.csv)

## Ma trận nghiệm thu offline

| AC | Trạng thái | Nơi kiểm và mức chứng cứ |
| --- | --- | --- |
| IQ-01 | PASS | Quality test: file hỏng, truncated, byte/pixel limit, GIF. 0 mock dispatch. |
| IQ-02 | PASS | REF-BLUR REJECT trước mock, kể cả verdict permissive. |
| IQ-03 | PASS | REF-01 quality PASS rồi mock domain. Full pipeline có extract. |
| IQ-04 | PASS | Bản v2: REF-OOS quality PASS, domain OUT_OF_DOMAIN chặn. V1 FAIL được giữ. |
| IQ-05 | PASS | Unclear, SENSITIVE, safety flag, intent không khớp và schema sai đều chặn. |
| IQ-06 | PASS | Manifest theo nguồn, mẫu số và mọi counterexample có evidence. Coverage tổng quát chưa đủ. |
| EB-01 | PASS | Mock pipeline pin binding và canonical validation. |
| EB-02 | PASS | Raw FAIL vẫn giữ khi projection riêng PASS. |
| EB-03 | PASS | Hai request trả đảo thứ tự và ca bị tráo ID. |
| EB-04 | PASS | Đổi ảnh/hash/revision/generation, cancel/supersede, guard trước extract và tại công bố. |
| EB-05 | PASS | Binding giả/thiếu, owner/scope lệch, hết quyền, nhiều ảnh. |
| EB-06 | PASS | Schema/attribute sai, duplicate mâu thuẫn không được bind. |
| EB-07 | PASS | IMG-B-01 catalog mock vẫn null cho UNCERTAIN/VISIBLE. |
| ST-01 | PASS | 40 trường hợp kỳ vọng synthetic, chấm theo dữ kiện. |
| ST-02 | PASS | Biên ngày/số khách, mức yêu cầu và phủ định, 31/02 giữ nghiệp vụ tách rời. |
| ST-03 | PASS | Đủ 7 case FAIL lịch sử có nguyên nhân chưa xác định và trạng thái review. |
| ST-04 | NOT_RUN | RAW_TRANSCRIPT_UNAVAILABLE. Không dùng đối chứng synthetic làm transcript thật. |
| ST-05 | PASS | Evidence chỉ metadata/nhãn. Không thêm raw audio/transcript hay chạm credentials. |

## Regression và điểm tiếp tục

Source tổng hợp đã test `4020090`. Tất cả lệnh dưới trả exit 0. [Evidence regression lọc từ output, đủ lệnh và hash log](evidence/sl00-offline-hardening-regression.json)

| Lệnh / môi trường | Kết quả |
| --- | --- |
| Node test với `--import ./apps/api/sl00-offline/no-network.mjs --test --test-concurrency=1` cho 7 suites | 70/70: quality 7, evidence 6, Whisper synthetic 41, Prompt B 3, Groq legacy 10, adapter 3. Hai negative probes có chủ đích bị chặn ở fetch/socket. |
| Node test `sl00.firebase.test.mjs` với preload loopback và demo emu `127.0.0.1:9099` | 1/1 PASS. Emulator lấy từ cache local, chỉ Auth, test ngoài loopback bị guard chặn. Đã tắt emulator sau test. |
| `pnpm build` và `pnpm check:mobile` | PASS API/worker build và mobile TypeScript. |

**Tổng hợp AC:** 17 PASS, 0 FAIL, 0 BLOCKED, 1 NOT_RUN (ST-04). Việc rà lời nói độc lập còn AUDIO_REVIEW_PENDING. Bản thử quality v1 có IQ-04 FAIL vẫn được giữ làm evidence. Cloud, auth thật và chất lượng production của các module mới chưa kiểm.

[Checkpoint](../CHECKPOINT.md) · [Kế hoạch Cloud mới chờ duyệt](SL00_Groq_Test_Plan.md#cloud-sau-offline-hardening--chờ-duyệt). Chưa nghiệm thu Groq tổng thể hay gate production. Cloud mới cần approval riêng.

## Lượt Cloud được duyệt sau offline hardening

Baseline eba0b12, runner 5cc352f. Đã khóa reference human-02 nhận 25/06, năm chưa nêu, cần bàn làm việc. Human-03 tại Đà Nẵng nhận 07/08 và trả 09/08, không suy năm. SHA-256 audio gốc, payload normalized và ảnh JPEG khớp evidence trước. Prompt/schema khóa theo candidate; dùng đúng model trong plan. [Khóa đầu vào](evidence/sl00-approved-cloud-lock.json) · [Evidence lượt mới](evidence/sl00-approved-cloud-run.json)

| Ca | Trạng thái | HTTP / latency | Evidence ngữ nghĩa |
| --- | --- | --- | --- |
| HC-GATE-ROOM | PASS | 200 / 905 ms | ROOM_INTERIOR, FIND_SIMILAR_ROOM, unclear=false, route=EXTRACT |
| HC-EXTRACT-BOUND | PASS | 200 / 981 ms | Projection PUBLISHED, 3/3 đặc điểm VISIBLE |
| HC-GATE-OOS | PASS | 200 / 1002 ms | OUT_OF_DOMAIN, UNSUPPORTED, unclear=false, route=ASK_OR_TEXT |
| HC-STT-DATE1 | NOT_RUN | — | Không có thao tác gửi audio và rà đồng thời trên trang local |
| HC-STT-DATE2 | NOT_RUN | — | Không có thao tác gửi audio và rà đồng thời trên trang local |

Qwen ghi 2583 token input, 109 token output, tổng 2692. Pacing giữa các lượt Qwen 31.007 và 31.042 giây. Headers cuối có 100 RPD và 7999 TPM theo headers tương ứng. Không gọi GPT, metadata auth hoặc retry. [Groq rate limits](https://console.groq.com/docs/rate-limits)

Trang loopback đã được chuẩn bị và thử với transcript synthetic. Phiên thực tế không nhận thao tác gửi để rà audio cùng phiên. Hai bản thu chưa gửi lên Groq, không sinh transcript và không có kết luận mới về ASR.

Evidence v2 7 PASS/5 FAIL và diagnostic retest 7 PASS/10 FAIL giữ nguyên. Catalog candidate và human-06 vẫn chưa kiểm Cloud trong lượt này. Backend projection nếu PASS chỉ là binding mock/fixture đã khoá theo scope và phiên bản ảnh, không phải tích hợp nghiệp vụ hoặc xác nhận tiện nghi. GATE 0 OPEN · SL01 NOT_STARTED.

Kiểm hồi quy trong lượt này qua 48/48 ca offline. Trang review được thử bằng transcript synthetic, trả Cache-Control no-store và từ chối gửi audio khi phiên chưa sẵn sàng.


### Trạng thái mở phiên tiếp nối

Giai đoạn offline dùng **0 request Cloud**. Lượt Cloud trước dùng 3 request Qwen, **3/3 PASS**. Whisper khi đó NOT_RUN. Catalog candidate và human-06 vẫn chưa kiểm Cloud. Evidence của lượt đó giữ nguyên.

Đã kiểm HTTP 200 và Cache-Control no-store cho trang loopback thật. Kiểm nút gửi, khóa phiên và ghi lựa chọn bằng dữ liệu giả. Ở thời điểm mở, tiến trình ở **WAITING_FOR_USER**, chưa gửi bản thu. Runner chỉ mở human-02 và human-03 theo hash/reference đã khóa. Tiến trình chốt riêng theo dõi journal đã lọc và ghi evidence, báo cáo cùng checkpoint khi phiên đóng.

## Kết quả phiên tiếp nối Whisper

Giai đoạn offline: 0 request Cloud. Lượt Cloud trước: 3 Qwen, 3/3 PASS; Whisper chưa chạy. Phiên tiếp nối chỉ có 2 lượt Whisper, tổng 5/5. Catalog candidate và human-06 vẫn chưa kiểm Cloud.

| Mẫu | Kết quả | Scorer | Rà thủ công | Phân loại |
| --- | --- | --- | --- | --- |
| human-02 | PASS | checkIn=MATCH, desk=MATCH | Khớp dữ kiện | Scorer và người rà cùng khớp |
| human-03 | FAIL | place=MATCH, checkIn=AMBIGUOUS, checkOut=MISSING | Khớp dữ kiện | Người rà xác nhận transcript khớp nhưng scorer không khớp |

Reference khóa: human-02 nhận 25/06, năm chưa nêu, cần bàn làm việc; human-03 Đà Nẵng, nhận 07/08, trả 09/08, năm chưa nêu.
Scorer và xác nhận thủ công được ghi riêng. Transcript không vào Git, log hay evidence. [Evidence nối tiếp](evidence/sl00-approved-whisper-continuation.json) · [Evidence lượt trước](evidence/sl00-approved-cloud-run.json).

Người rà nhớ cụm “trẻ ngày 9 tháng 8” và báo Whisper đã nhận “trả” thành “trẻ”. Đây là lời nhớ sau phiên. Transcript gốc đã được bỏ nên chưa thể kiểm chứng độc lập lỗi ASR được báo hoặc xác định scorer có lỗi hay đang phản ánh việc thiếu dấu hiệu ngày trả phòng. Giữ kết quả FAIL và các trường scorer như đã ghi. [Annotation human-03](evidence/sl00-approved-whisper-human-03-review-annotation.json).

GATE 0 OPEN · SL01 NOT_STARTED.
