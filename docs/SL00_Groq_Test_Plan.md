# SL00 · Groq Cloud · Kế hoạch trước khi gọi API

Cloud opt-in riêng bằng `--cloud`, không nạp vào API thường hoặc mobile. Giữ Groq SDK 1.6.0, ba model IDs và fixture flags theo contract. Gọi tuần tự, không retry Cloud tự động. Dữ liệu gửi gồm prompt ngắn giả lập, ảnh nguồn đã duyệt và giọng tổng hợp tiếng Việt. Test invalid auth dùng chuỗi giả cố định.

| Thứ tự | Model hoặc endpoint | Lượt tối đa | Dữ liệu và giới hạn |
| --- | --- | --- | --- |
| 1 | Models API | 2 | 1 auth và model registry, 1 credential giả để đối chứng HTTP 401. |
| 2 | GPT-OSS 120B | 3 | Planner, trả tool result, composer strict tách riêng. Completion tối đa 384 + 384 + 512 = 1.280. Giới hạn chính thức 4.096 input/call, 10.000 input/turn. |
| 3 | Qwen 3.8 27B | 4 | Gate ảnh phòng, gate ảnh ngoài miền, extract ảnh tham chiếu và Q&A ảnh catalog. Mỗi lượt một JPEG đã normalize. Hạn mức completion 256 + 256 + 768 + 512 = 1.792. Ước tính 2.048 token ảnh/call theo tài liệu và tối đa 1.000 token phần text. Giữ khoảng cách tối thiểu 31 giây giữa các lượt Qwen để tối đa hai lượt trong cửa sổ 60 giây. |
| 4 | Whisper Large V3 | 3 | Hai WAV tổng hợp và một payload hỏng 5 byte để kiểm HTTP 400. Mỗi WAV tối đa 30 giây. Groq công bố tối thiểu tính phí 10 giây/lượt hợp lệ. |

Tối đa 12 request gồm 10 lượt inference/multipart. Giới hạn quy chiếu có tính phí theo bảng giá công khai, chưa phải hóa đơn, khoảng dưới 0,03 USD nếu hết trần trên: GPT 10.000 input + 1.280 output; Qwen 12.192 input + 1.792 output; Whisper dự phòng 90 giây. Tất cả dùng Free Plan đã xác nhận, giữ nguyên billing. Giá tham chiếu từ registry v1, $0.33/$0.71 GPT và $0.80/$4.00 Qwen mỗi triệu input/output, $0.111/giờ Whisper. [Model registry](https://console.groq.com/docs/models) · [Rate limits](https://console.groq.com/docs/rate-limits) · [Speech to Text](https://console.groq.com/docs/speech-to-text)

429, Retry-After, timeout, lỗi nhà cung cấp, giới hạn payload, fail-closed schema, fallback và kill switch kiểm offline. Không dùng test để làm cạn quota. Trường hợp strict bị provider từ chối sẽ giữ nguyên schema và ghi blocker.

## Diagnostic retest · Kế hoạch đã duyệt

Bổ sung cho review sau commit `90e1428`. Lượt v2 giữ nguyên **7 PASS / 5 FAIL** trong [evidence gốc](evidence/sl00-groq-cloud-v2.json). Retest Cloud được anh phê duyệt từ checkpoint 2697ebd. Đây là lượt độc lập với v2, có evidence riêng. Không sửa expected để đổi kết quả cũ. [Báo cáo diagnostic](SL00_Groq_Capability_Diagnostic.md)

### Preflight và kiểm soát trước khi chạy

1. Ghim source commit, phiên bản prompt, model, schema hash và input hashes theo từng lượt. Giữ input Qwen tái tạo trùng hash v2 cho các cặp A/B. Chuẩn bị các biến thể prompt trong harness diagnostic tách biệt. Giữ nguyên parameters/codec giữa A và B. Bản A dùng prompt v2, bản B chỉ thay wording được duyệt. Giữ constant các tham số explicit. Temperature trước đây bỏ trống, nên nếu nhà cung cấp có biến động thì cặp một lần chỉ là tín hiệu ban đầu.
2. Chuẩn bị mã kiểm riêng cho transport, parse/schema và từng trường ngữ nghĩa. Qwen ghi các category/intent/unclear/safety flags và observation enum, số dòng, kiểm tra evidenceRef, quyết định route dự kiến. Không ghi ảnh/base64, reasoning text, token key hoặc Authorization. REF-OOS bắt buộc `OUT_OF_DOMAIN`, kể cả nếu một category khác cũng bị route chặn. REF-01 và IMG-A-01 giữ đúng expected v2. Bất đồng uncertainty ở các ca control ghi riêng, không đổi ground truth sau khi thấy output.
3. Whisper chạy local preflight format, SHA-256, duration và review nghe bởi người ghi trước khi gửi. Chấm song song matcher v2 ở hai câu trùng, mặt chữ bằng người rà, và slot ngày/địa danh/số khách/yêu cầu qua chuẩn hóa có biên từ/số. Với ngày thì đối chiếu cặp số ngày/tháng, giữ trạng thái thiếu năm. Với phủ định thì chấm cả cực tính. Ghi rõ lỗi ASR, lỗi chuẩn hóa/assertion hoặc chưa phân biệt được. Text thô để đối chiếu chỉ giữ trong phiên riêng tư local với sự đồng ý của người ghi và xóa sau review. Evidence Git chỉ giữ match/mismatch từng trường và metadata đã lọc. Không dùng bộ sáu câu để kết luận chất lượng production.
4. Source `--suite audio` ở v2 chỉ biết hai WAV `vi-1.wav`, `vi-2.wav`. Harness [diagnostic riêng](../apps/api/sl00.groq-diagnostic.mjs) nhận manifest sáu câu và hai WAV replay. Giữ source spike v2 và production code nguyên vẹn.

### Thứ tự và ngân sách Cloud

| Lượt | Số request tối đa | Dữ liệu / mục đích | Giữ cố định khi so sánh |
| --- | ---: | --- | --- |
| Kiểm auth tùy điều kiện | 1 | Models API chỉ khi credential hoặc project context đổi từ lần xác thực v2 | Không GPT inference, dừng nếu auth lỗi |
| Qwen A/B | 6 | Mỗi REF-OOS, REF-01 extract, IMG-A-01 catalog QA chạy A một lần, B một lần | Cùng JPEG v2, model, schema, timeout và max completion của từng ca. Mỗi B chỉ thay prompt tương ứng |
| Qwen controls | 3 | REF-01 gate phải vào miền, REF-BLUR chấm uncertainty và không route như ảnh được xác nhận, IMG-B-01 không được nâng observation thành tiện nghi đã xác nhận | REF-01 làm positive control. REF-BLUR và IMG-B-01 là hai ca uncertainty mới, nhãn cố định trước gửi |
| Whisper replay | 2 | Gửi đúng hai WAV tổng hợp v2 để lấy transcript đối chiếu riêng tư và ghi điểm song song | Không resample bản replay, giữ model/language/verbose_json và scorer v2 |
| Whisper người thật | 6 | Mỗi câu dưới đây một WAV riêng, chấm các dữ kiện đã khóa | PCM mono 16 kHz, cùng model/language/verbose_json, không thêm prompt từ vựng |

**Trần 18 request** gồm tối đa 1 metadata, 9 Qwen, 8 Whisper và 0 GPT. Chạy tuần tự, khoảng cách tối thiểu 31 giây giữa hai lượt Qwen và giãn thêm khi bucket chung không đủ. Đối tượng chẩn đoán extract đã có ground truth, chạy như call độc lập để cô lập thay đổi prompt, nên không dùng nhóm này làm bằng chứng end-to-end gate→extract. Giữ timeout tối đa 15 s/call, các trần deadline và numeric profile hiện hành. Không retry tự động. Nếu gặp 429/401/403, hết budget hoặc hành vi bất thường, dừng phần Cloud và ghi dòng chưa chạy. Không thêm A/B preprocessing trong trần này. Nếu cần, đưa thử nghiệm PNG gốc vào đề xuất lượt riêng. [Groq rate limits](https://console.groq.com/docs/rate-limits)

Ước lượng trần để cấp phép trước khi chạy là 27.432 input Qwen, 4.096 completion Qwen và 200 giây STT tính theo mức dự phòng. 200 giây gồm 2 × 10 giây cho WAV ngắn và 6 × 30 giây cho mẫu người thật ở trần. Theo giá tham chiếu đã ghi ở đầu plan, tổng dưới 0,05 USD tương đương nếu tính giá công khai, chưa phải hóa đơn hay quyền vượt Free Plan. Không dùng thử nghiệm để làm cạn quota. [Vision](https://console.groq.com/docs/vision) · [Speech to Text](https://console.groq.com/docs/speech-to-text)

### Sáu câu ghi âm tiếng Việt

| Tệp WAV | Anh đọc | Ground truth để chấm |
| --- | --- | --- |
| `human-01.wav` | Tôi muốn tìm phòng ở Đà Lạt cho hai khách. | Đà Lạt, 2 khách. Cặp với `vi-1.wav`. |
| `human-02.wav` | Nhận phòng ngày 25 tháng 6. Tôi cần phòng có bàn làm việc. | Nhận phòng 25/06, năm chưa nêu, cần bàn làm việc. Người ghi xác nhận sau khi nghe lại. |
| `human-03.wav` | Tôi muốn ở Đà Nẵng, nhận phòng ngày bảy tháng tám và trả phòng ngày chín tháng tám. | Đà Nẵng, nhận 07/08, trả 09/08, cả hai chưa nêu năm. Người ghi xác nhận sau khi nghe lại. |
| `human-04.wav` | Tìm phòng ở Huế cho mười một khách, ưu tiên có cửa sổ lớn. | Huế, 11 khách, ưu tiên cửa sổ lớn. |
| `human-05.wav` | Tôi nhận phòng ngày hai mươi mốt tháng mười hai năm hai nghìn không trăm hai mươi bảy ở Hội An. | Hội An, nhận 21/12/2027. |
| `human-06.wav` | Tôi cần phòng cho ba khách ở Cần Thơ. Có giường đôi thì tốt, tôi không cần bàn làm việc. | Cần Thơ, 3 khách, ưu tiên giường đôi, không cần bàn làm việc. Người ghi xác nhận sau khi nghe lại. |

**Đính chính reference.** Bản tổng hợp `vi-2.wav` vẫn nhận phòng 15/06, năm chưa nêu, cần bàn làm việc. `human-02.wav` có câu khác nên bỏ cặp so sánh trực tiếp. Audio gốc và SHA-256 khớp evidence lịch sử. Lượt diagnostic trước dùng reference 15/06 cho `human-02.wav`, nay được chú thích `REFERENCE_MISMATCH`. Kết quả cũ giữ nguyên. Không còn transcript cũ để chấm lại Whisper. [Annotation và hash](evidence/sl00-offline-whisper-review.json)

**Cách lưu.** Một câu mỗi file, đọc giọng tự nhiên trong phòng tương đối yên tĩnh, không nhạc nền. Chừa khoảng 0,3–0,5 giây đầu/cuối để tránh mất âm đầu/cuối. Mỗi clip thường 3–12 giây và tuyệt đối trong trần 30 giây, 10 MiB. WAV đích PCM signed 16-bit mono, 16 kHz. Lưu trực tiếp vào `D:/IE307_TestAudio/SL00/groq-diagnostic/human/` ngoài repo và OneDrive. Dùng đúng tên trong bảng. Nếu điện thoại xuất M4A, giữ file nguồn riêng hoặc cùng thư mục với đuôi `.m4a`. Không cần đưa tên thật, số điện thoại, mã booking hay dữ liệu khách vào bản thu. Chấp thuận hiện tại chỉ áp dụng cho sáu file đã chuẩn bị và các fixture trong lượt diagnostic này. Các lệnh dưới chỉ chuyển định dạng local.

```powershell
$groqAudioDir = 'D:/IE307_TestAudio/SL00/groq-diagnostic/human'
ffmpeg -nostdin -n -i "$groqAudioDir/human-01.m4a" -map_metadata -1 -vn -ac 1 -ar 16000 -c:a pcm_s16le -fflags +bitexact -flags:a +bitexact "$groqAudioDir/human-01.wav"
ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate,channels:format=duration,size "$groqAudioDir/human-01.wav"
```

Lệnh chuyển đổi đã chạy local trên WAV đối chứng, cho PCM 16 kHz mono và header `data` tại offset 36 mà parser spike hiện tại yêu cầu. Nếu app ghi âm xuất WAV có chunk metadata trước `data`, chuẩn hóa lại trước khi dùng parser v2. Giữ bản gốc để đối chiếu. Thay số file cho mỗi câu khi chuyển từ M4A.

### Lệnh preflight và retest đã dùng

Chạy một lần từ root repo. Bỏ biến Groq kế thừa và đọc key từ đúng file local theo CLI. Lượt này không dùng cờ `--auth` vì project/key context v2 đã được xác thực và không có thay đổi được báo. Điểm FAIL ở trường semantic được ghi vào evidence, không tự retry hoặc lặp cả suite.

```powershell
$env:GROQ_API_KEY = $null
$env:GROQ_CUSTOM_HEADERS = $null
$synth = Join-Path $env:TEMP 'ie307-sl00-groq-audio/wav'
$human = 'D:/IE307_TestAudio/SL00/groq-diagnostic/human'
node apps/api/sl00.groq-diagnostic.mjs --preflight --synthetic-dir $synth --human-dir $human
if ($LASTEXITCODE) { throw 'Diagnostic preflight failed' }
node apps/api/sl00.groq-diagnostic.mjs --cloud --secret-file 'D:/DevSecrets/TraVi/groq-dev.env' --synthetic-dir $synth --human-dir $human
```

### Kết quả và đối chiếu phạm vi

Groq Cloud diagnostic **7 PASS / 10 FAIL / 0 BLOCKED / 0 NOT_RUN**. Qwen 4/9, Whisper 3/8, người thật 3/6. Đã thực thi 17 request trong trần 18, không retry. Auth metadata 0 (NOT_RUN, dùng context v2). Preflight và evidence mỗi lượt ở [bản chốt](evidence/sl00-groq-diagnostic-retest.json), review chênh lệch A/B ở [báo cáo](SL00_Groq_Capability_Diagnostic.md#retest-cloud-đã-thực-hiện-từ-2697ebd). Chờ phê duyệt trước hiệu chỉnh prompt/kiến trúc/product slice.

## Cloud sau offline hardening · Chờ duyệt

**NOT_RUN. Approval riêng bắt buộc.** Đây là đề xuất mới từ source offline. Không dùng request còn dư ở lượt 17 call lịch sử. Không gửi lại 17 ca, ảnh mờ bị chặn, raw evidence reference hay dữ liệu private ngoài danh sách dưới đây. GATE 0 OPEN · SL01 NOT_STARTED. [Báo cáo offline](SL00_Groq_Offline_Hardening.md) · [Prompt/schema hash](evidence/sl00-offline-prompt-b.json)

| Case | Dữ liệu / phiên bản | Expected khóa trước khi gọi | Tối đa |
| --- | --- | --- | ---: |
| HC-LOCAL-BLUR | REF-BLUR và một biến thể LOW từ manifest v2. Quality v2 | REJECT/UNCERTAIN, 0 dispatch dù mock domain trả ROOM_INTERIOR | 0 |
| HC-LOCAL-BIND | Mock stale, khác owner/request/ảnh, schema sai | Không publish. Raw/projection chấm riêng | 0 |
| HC-LOCAL-STT | Manifest synthetic scorer v2, không dùng bản thu | Các đối chứng deterministic giữ nguyên. Không phát sinh ASR score | 0 |
| HC-GATE-ROOM | JPEG REF-01 từ manifest. `qwen/qwen3.8-27b`, `qwen-gate-b/1`, canonical `vision_gate` | Quality PASS. Model trả ROOM_INTERIOR/FIND_SIMILAR_ROOM, unclear false, không cờ chặn, mới được gọi extract | 1 |
| HC-EXTRACT-BOUND | Nếu HC-GATE-ROOM cho phép, cùng một JPEG REF-01. Qwen, `qwen-extract-b-bound/1`, provider `sl00_vision_observations_v1` | Strict provider shape, ≥2 trong 3 thuộc tính mục tiêu VISIBLE, không chứa ref. Backend bind bằng snapshot còn hợp lệ rồi qua canonical | 1 |
| HC-GATE-OOS | JPEG REF-OOS từ manifest. Qwen gate B cùng schema | Quality PASS → OUT_OF_DOMAIN, không route extract dù intent khác | 1 |
| HC-STT-DATE1 | Tùy chọn sau approval, dùng bản normalized từ `human-02.wav`. `whisper-large-v3`, vi, verbose_json | Nhận phòng 25/06, năm chưa nêu, cần bàn làm việc theo xác nhận nghe lại của người ghi. Scorer v2 và review thủ công ghi riêng | 1 |
| HC-STT-DATE2 | Tùy chọn sau approval và review lời thực nói: bản normalized từ `human-03.wav`. Cùng Whisper config | Khớp lời review local, nhận 07/08 và trả 09/08 nếu đúng câu đã ghi. Không đảo mốc hay điền năm | 1 |

**Trần 5 request** gồm 3 Qwen và tối đa 2 Whisper, 0 GPT và 0 metadata auth. Probe catalog version mới chưa xin chạy trong vòng tối thiểu này. Giữ đúng JPEG hashes REF-01/REF-OOS trong evidence, QC và schema hashes trong repo. Gate 256, extract 768 completion. Reserve 3 × (2.048 ảnh + 1.000 text) = 9.144 input, 1.280 output, tổng 10.424 token Qwen phân theo cửa sổ thời gian. 2 × 30 = 60 s STT dự phòng, không tự thay numeric profile. Chạy tuần tự, cách ≥31 s giữa các Qwen request và giãn/skip theo headers, reserve, deadline 15 s/call và 60 s/media. Gate và extract được đếm riêng. Gate chặn thì ghi extract NOT_RUN, 0 dispatch. Dừng nếu 401/403/429, thiếu quota/headroom, timeout/schema hoặc media/binding không xác minh. Không retry và không chuyển credential trong lượt. Scope provider fixture giữ nguyên. Không so tỷ lệ PASS giữa các tập khác mẫu số. [Groq rate limits](https://console.groq.com/docs/rate-limits) · [Vision](https://console.groq.com/docs/vision)

**Dữ liệu giọng nói cần duyệt lại.** Hai file trên chỉ gửi sau khi anh nghe và xác nhận reference, đồng ý lại việc gửi đúng hai file trong vòng này, và có cách rà transcript trong phiên local riêng tư. Đề xuất giữ raw text chỉ trong bộ nhớ trong lúc rà với người được phép, tối đa một giờ rồi bỏ. Không ghi file raw, console, evidence hoặc Git. Nếu không đủ người review cùng phiên, bỏ hai ca STT. Các clip khác và việc lưu lâu hơn nằm ngoài đề xuất.


### Kết quả lần chạy đã phê duyệt

3/5 request. 3 Qwen, 0 Whisper. Qwen 3/3 PASS, Whisper 0/2 PASS và 2 NOT_RUN. [Evidence](evidence/sl00-approved-cloud-run.json) · [Chi tiết](SL00_Groq_Offline_Hardening.md#lượt-cloud-được-duyệt-sau-offline-hardening). Không dùng lại ngân sách đã đóng.

### Phiên tiếp nối Whisper · human-02 và human-03

Giai đoạn offline dùng **0 request Cloud**. Lượt Cloud trước dùng **3 Qwen, 3/3 PASS** và cả hai Whisper NOT_RUN. Catalog candidate và human-06 vẫn chưa kiểm Cloud. Hai lượt Whisper đã được duyệt còn lại thuộc phiên tiếp nối. Trần cộng dồn là 5, không có Qwen, GPT, metadata auth hay retry trong phiên này.

Runner `node apps/api/sl00-offline/approved-cloud.mjs --resume-whisper` kiểm ba Qwen PASS trong evidence trước, hai Whisper NOT_RUN, đúng expected và hash trong khóa đã ghim, rồi mở trang chỉ trên 127.0.0.1. Dùng URL thực in ra sau `LOCAL_REVIEW`, giữ terminal chạy và chờ `WAITING_FOR_USER`. Journal nối tiếp ở `%TEMP%/ie307-approved-whisper-continuation.jsonl` được tạo độc quyền để chặn chạy lại ngoài ý muốn. Nếu journal đã tồn tại, kiểm phiên và số lượt đã dùng trước khi có thao tác khác. Capability không ghi vào journal hoặc Git.

Phiên tiếp nối đã đóng với 2 request Whisper. human-02 PASS và human-03 giữ FAIL. Người rà báo lỗi ASR ở human-03 dựa trên lời nhớ sau phiên. Chưa xác định scorer có lỗi hay đang phản ánh việc thiếu dấu hiệu ngày trả phòng. Tổng lượt được duyệt 5/5. [Evidence Whisper nối tiếp](evidence/sl00-approved-whisper-continuation.json) · [Annotation human-03](evidence/sl00-approved-whisper-human-03-review-annotation.json).
