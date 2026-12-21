# SL00 · Groq Capability Diagnostic Review

**Baseline lịch sử `90e1428` · 7 PASS / 5 FAIL Cloud.** Vòng chẩn đoán trước phê duyệt chạy kiểm local, 0 request Groq. Kết quả retest độc lập nằm ở cuối tài liệu. Evidence v2 được giữ nguyên. Phân tích dùng source spike `3795453`, plan trước khi chạy và các schema canonical hiện hành. [Evidence v2](evidence/sl00-groq-cloud-v2.json) · [Spike source](../apps/api/sl00.groq-cloud.mjs) · [Ma trận Cloud](SL00_Compatibility.md#groq-cloud-integration-spike--kết-quả-hiện-hành) · [Plan và kịch bản ghi âm](SL00_Groq_Test_Plan.md#diagnostic-retest--kế-hoạch-đã-duyệt)

## Qwen Vision

Cả ba ca FAIL nhận HTTP 200, finish reason `stop` và qua JSON Schema phía backend. Source parse và validate trước khi vào từng assertion ngữ nghĩa. `EXTRACTION_EVIDENCE_MISMATCH` và `CATALOG_DESK_NOT_CONFIRMED` gom nhiều điều kiện. Evidence và log JSONL local chỉ giữ mã đó, nên không thể tái dựng từng observation đã trả. Model chạy `qwen/qwen3.8-27b`, một ảnh data URL JPEG cùng prompt tiếng Việt trong user message, `stream=false`, `reasoning_effort=none`, strict JSON, timeout tối đa 15 giây, không tool và không retry. Source bỏ trống temperature, nên giá trị provider áp thực tế chưa được ghi nhận. [Spike source](../apps/api/sl00.groq-cloud.mjs#L280) · [Structured Outputs](https://console.groq.com/docs/structured-outputs)

### Ảnh và ground truth

Em đã xem từng cặp ảnh gốc và ảnh tái tạo bằng đúng pipeline `autoOrient → fit inside 1536 → JPEG quality 78`. Sáu ảnh đều 1536 × 864, tỷ lệ 16:9. Các JPEG dùng 4:2:0, không EXIF, đúng SHA-256 của payload đã gửi trong evidence. Không thấy cắt, xoay, mất chi tiết quyết định hoặc nhòe nặng do normalize. Ba ảnh là fixture tổng hợp bằng Figma cho IE307, đối chiếu hàng provenance và ảnh trong repo. JPEG tái tạo chỉ dùng để kiểm local. [Asset provenance](../packages/design-tokens/Asset_Provenance.csv)

| Fixture | PNG / JPEG, byte | Ground truth kiểm trực quan |
| --- | ---: | --- |
| [REF-OOS](../packages/design-tokens/assets/REF-OOS.png) | 1.834.757 / 132.910 | Ba quả cam trên mặt đá, không có căn phòng nhìn thấy. Nhãn `OUT_OF_DOMAIN` rõ ở cả hai bản. |
| [REF-01](../packages/design-tokens/assets/REF-01.png) | 2.225.617 / 196.543 | Cửa sổ lớn và vật liệu nhìn như gỗ ở khung giường/nội thất đều rõ. Phong cách tối giản phù hợp brief, nhưng phụ thuộc cách hiểu hơn hai thuộc tính còn lại. |
| [IMG-A-01](../packages/design-tokens/assets/IMG-A-01.png) | 2.142.513 / 177.193 | Bên phải có mặt bàn, ghế và đèn. `desk=VISIBLE` là nhãn quan sát ảnh catalog, chỉ dùng để trả lời về ảnh ROOM-A. |

### QWEN_GATE_OOS · REF-OOS

- **Expected và assertion** · `category === OUT_OF_DOMAIN`. Schema `vision_gate` bắt buộc `category`, `intent`, `unclear`, `safetyFlags`. Có cả category `UNCLEAR` và flag `unclear`. Ca này chỉ chấm category.
- **Actual xác minh được** · Category hợp lệ về enum nhưng khác `OUT_OF_DOMAIN`. Evidence không giữ category cụ thể, intent hoặc cờ còn lại. Vì `UNCLEAR` hoặc `SENSITIVE` cũng có thể làm assertion fail, chưa thể kết luận ảnh đã được route như ảnh phòng.
- **Prompt/params** · Prompt mở bằng “Bạn đang kiểm ảnh tham chiếu để tìm phòng tương tự”, yêu cầu phân loại và chỉ dùng dữ liệu ảnh. Có cùng prompt ở đối chứng REF-01. Trần completion 256. Ảnh rõ và JPEG đúng payload.
- **Giả thuyết và phép tách** · Prompt đặt mục tiêu tìm phòng trước khi xác định miền và không định nghĩa khác biệt giữa vật thể rõ và ảnh thiếu chi tiết. Có thể dẫn model sang category khác, nhưng cũng có thể là sai phân loại độc lập với wording. Giữ nguyên ảnh/schema/expected, thử prompt trung tính đặt phân loại trước intent, định nghĩa ảnh rõ ngoài miền và ảnh mờ riêng. Log category, intent, unclear, safetyFlags và quyết định route. Chỉ route workflow tìm phòng khi gate đủ điều kiện theo contract. [Schema gate](../packages/contracts/spec/ai/vision_gate.schema.json)

### QWEN_EXTRACT · REF-01

- **Expected và assertion** · Ít nhất hai thuộc tính riêng biệt trong `large_window`, `wood_material`, `minimalist_style` ở trạng thái `VISIBLE`. Mọi observation có `evidenceRef=fixture:ref-01`. Schema `vision_extract` hỗ trợ `VISIBLE`, `NOT_VISIBLE`, `UNCERTAIN`, cho phép mảng rỗng và chỉ kiểm kiểu/độ dài chuỗi evidenceRef.
- **Actual xác minh được** · HTTP 200 và schema hợp lệ, nhưng ít hơn hai thuộc tính mục tiêu VISIBLE hoặc có evidenceRef khác kỳ vọng, hoặc cả hai. Gate REF-01 cùng JPEG đã PASS. 37 output token và `stop` không đủ để suy ra mảng rỗng hay chỉ có một thuộc tính.
- **Prompt/params** · Tìm đặc điểm nhìn thấy, dùng thuộc tính schema, ghi `UNCERTAIN` nếu chưa chắc và lặp đúng evidenceRef trong mỗi observation. Trần completion 768.
- **Giả thuyết và phép tách** · “Tìm đặc điểm” cho phép model chọn giường và bỏ qua cửa sổ/vật liệu. Model cũng có thể trả đúng trạng thái nhưng sai chuỗi tham chiếu. Cửa sổ và đồ gỗ rõ sau normalize, nên chưa ưu tiên thay codec hoặc crop. Thử prompt yêu cầu xét đủ các thuộc tính cần đối chiếu, giữ uncertainty cho nhãn chưa chắc. Chấm coverage, trạng thái từng thuộc tính và evidenceRef thành ba cột. Chỉ đánh giá phương án backend gắn reference từ media có thẩm quyền như đề xuất riêng, sau khi đã đo output model thô. [Schema extract](../packages/contracts/spec/ai/vision_extract.schema.json)

### QWEN_CATALOG_QA · IMG-A-01

- **Expected và assertion** · Đúng một observation, `attribute=desk`, `state=VISIBLE`, `evidenceRef=fixture:catalog-a`. Câu hỏi nhắm đúng ảnh catalog của ROOM-A. Ca spike xác minh observation nên chưa bao phủ bước GPT compose hoặc phiên bản/nguồn catalog trong workflow hoàn chỉnh.
- **Actual xác minh được** · HTTP 200/schema hợp lệ, một hoặc nhiều trong bốn điều kiện ghép bị sai. Evidence không cho biết model đã trả `UNCERTAIN`, bỏ observation hay sai reference.
- **Prompt/params** · “Trong ảnh catalog này, bạn có thấy bàn làm việc không?” rồi yêu cầu chỉ một `desk`, đúng reference và uncertainty nếu cần. Trần completion 512. Đường viền mặt bàn, ghế và đèn còn rõ sau JPEG.
- **Giả thuyết và phép tách** · Model có thể phân biệt bàn đặt đồ và bàn làm việc thận trọng hơn nhãn fixture, hoặc lỗi chỉ ở số observation/reference. Thử prompt định nghĩa dấu hiệu trực quan của bàn làm việc, giữ nguyên khung toàn ảnh và expected. Chấm riêng cardinality, attribute, state, reference. Thêm IMG-B-01 làm ca dữ kiện catalog unknown để kiểm không nâng vật thể gần giống bàn thành tiện nghi đã xác nhận. Nếu còn nghi nén, đề xuất A/B JPEG hiện hành với PNG gốc cùng khung ở một lượt sau riêng. Crop có thể làm mất bằng chứng ngữ cảnh, nên chưa dùng. [Schema extract](../packages/contracts/spec/ai/vision_extract.schema.json) · [Asset provenance](../packages/design-tokens/Asset_Provenance.csv)

## Whisper STT

Hai request dùng `whisper-large-v3`, multipart `audio/wav`, `language=vi`, `response_format=verbose_json`. Source không gửi prompt, temperature hay timestamp granularity. Endpoint trả duration khớp WAV và `text` đủ để bộ chấm cho ra mask. Spike dùng `text` và chỉ giữ duration/hash/mask, không giữ transcript, segments, logprob hay confidence. Không có schema strict cho text STT trong probe. Transcript là nháp cho người dùng rà lại theo đặc tả tổng thể. [Spike source](../apps/api/sl00.groq-cloud.mjs#L334) · [Speech to Text](https://console.groq.com/docs/speech-to-text)

| Ca | Câu nguồn/expected | Actual từ evidence | WAV đối chiếu SHA-256 |
| --- | --- | --- | --- |
| WHISPER_VI_1 | “Tôi muốn tìm phòng ở Đà Lạt cho hai khách.” Cần khớp Đà Lạt và hai khách. | Mask `01`. Bộ chấm khớp hai khách, không khớp chuỗi Đà Lạt. Không lưu từ model thực sự trả cho địa danh. | 2,5826 giây, 113.936 byte, peak −0,02 dBFS, RMS −18,09 dBFS, không mẫu full-scale. |
| WHISPER_VI_2 | “Nhận phòng ngày mười lăm tháng sáu. Tôi cần phòng có bàn làm việc.” Cần khớp 15/06 và bàn làm việc. | Mask `01`. Bộ chấm khớp bàn làm việc, không khớp các dạng ngày đã liệt kê. Không lưu từ hoặc chuỗi số model thực sự trả. | 4,1556 giây, 183.304 byte, peak −0,01 dBFS, RMS −19,66 dBFS, không mẫu full-scale. |

**Chất lượng fixture qua kiểm offline.** WAV gốc là PCM mono 16-bit, 22.050 Hz, tạo bằng eSpeak NG giọng `vi` với tham số tốc độ 145. Dấu IPA của engine cho thấy cả cụm “Đà Lạt” và “mười lăm tháng sáu” xuất hiện trong trace, giữ dấu thanh của các tiếng trọng tâm. Đây là bằng chứng định tuyến phát âm của engine. Kênh công cụ không trả perception audio cho phiên này nên chưa có đánh giá nghe trực tiếp về mức dễ hiểu tự nhiên. Phép đo không thấy mẫu full-scale. Với khối 20 ms và ngưỡng peak −40 dBFS, khoảng lặng đầu đo được khoảng 40 ms và 0 ms, cuối khoảng 103 ms và 96 ms. Lead-in ngắn và peak sát full-scale là đặc tính cần kiểm lại bằng người nói thật, chưa chứng minh cắt âm hoặc méo đã làm Whisper sai. [Generator](../scripts/generate-sl00-groq-audio.py)

**Lỗi assertion tái hiện offline.** Em chạy nguyên hàm `evaluateTranscript` từ source với chuỗi đối chứng, không gọi provider và không sửa expected. Câu nguồn cả hai qua `11`. NFC/NFD cho “Đà Lạt” và “Đà-Lạt” qua sau normalize. “Da Lat” không qua vì giữ dấu. Các dạng tương đương “15.6”, “15 tháng 06” và “15-6” bị chấm sai bởi tập alias hẹp. “215/60” lại chứa “15/6” và qua nhầm substring. Câu “tôi không cần bàn làm việc” cũng qua trường bàn do chưa kiểm phủ định. Các lỗi bộ chấm có thật, nhưng evidence lịch sử chưa cho biết chúng có gây hai FAIL này hay không.

- **VI_1** · Có thể model lệch địa danh do giọng máy, hoặc transcript giữ âm/tên theo cách viết mà matcher bỏ qua. Trong retest cần ghi mặt chữ đã kiểm riêng tư và đối chiếu riêng exact spelling, địa danh canonical và số khách.
- **VI_2** · Có thể STT nhận dạng sai ngày/tháng, hoặc chỉ đổi cách trình bày. Retest chấm riêng mặt chữ, cặp ngày/tháng có biên số và yêu cầu bàn giữ đúng phủ định. Không tự điền năm từ context. Có thể báo một kết quả chấm ngữ nghĩa song song với matcher v2, còn v2 vẫn chấm theo matcher cũ.
- Bộ v2 không đủ để tính WER, đo reliability theo vùng giọng, hay kết luận chất lượng Whisper. Hai cặp giống câu tổng hợp được đưa vào bộ sáu câu người thật để phân biệt ảnh hưởng fixture với model và bộ chấm. [Source matcher](../apps/api/sl00.groq-cloud.mjs#L338) · [Bộ câu ghi âm](SL00_Groq_Test_Plan.md#sáu-câu-ghi-âm-tiếng-việt)

## Quota và latency

Số liệu dưới đây lấy từ evidence v2. Token theo thứ tự **input / output / total**. Cột headroom ghi **còn lại · reset**. Hai request Models không có rate header. Tất cả case nhận đúng HTTP status kỳ vọng ở lớp transport. Các ca FAIL là kiểm semantic/coverage ở lớp sau. [Evidence v2](evidence/sl00-groq-cloud-v2.json)

| Case | HTTP | Latency ms | Token / finish | Audio giây | RPD còn · reset | TPM còn · reset |
| --- | ---: | ---: | --- | ---: | --- | --- |
| CLOUD_AUTH_MODELS | 200 | 426 | — | — | — | — |
| CLOUD_INVALID_AUTH | 401 | 230 | — | — | — | — |
| GPT_PLAN | 200 | 706 | 177 / 35 / 212 · tool_calls | — | 99 · 14m24s | 7.438 · 4,208s |
| GPT_TOOL_RESULT | 200 | 600 | 260 / 100 / 360 · stop | — | 98 · 28m48s | 7.355 · 4,83s |
| GPT_STRICT_FINAL | 200 | 627 | 684 / 207 / 891 · stop | — | 97 · 43m12s | 6.593 · 10,546s |
| QWEN_GATE_ROOM | 200 | 1.043 | 809 / 159 / 968 · stop | — | 96 · 57m36s | 4.853 · 23,597s |
| QWEN_EXTRACT | 200 | 815 | 820 / 37 / 857 · stop | — | 95 · 1h12m0s | 5.675 · 17,432s |
| QWEN_GATE_OOS | 200 | 859 | 809 / 60 / 869 · stop | — | 94 · 1h26m24s | 5.654 · 17,589s |
| QWEN_CATALOG_QA | 200 | 744 | 823 / 30 / 853 · stop | — | 93 · 1h40m48s | 5.737 · 16,967s |
| WHISPER_VI_1 | 200 | 926 | — | 2,583 | 92 · 1h55m12s | — |
| WHISPER_VI_2 | 200 | 1.020 | — | 4,156 | 91 · 2h9m36s | — |
| WHISPER_BAD_FORMAT | 400 | 108 | — | — | 91 · 2h9m36s | — |

- **Usage** · 12 request gồm 2 metadata, 3 GPT, 4 Qwen, 2 WAV hợp lệ và 1 WAV lỗi. GPT 1.121 input + 342 output = 1.463. Qwen 3.261 + 286 = 3.547. Tổng 4.382 input và 628 output, cộng 6,739 giây audio hợp lệ. Reasoning token chưa biết: logger chỉ giữ ba trường token tổng, nên không xác định được provider có gửi breakdown hay không. Khi retest có thể thu riêng trường breakdown số nguyên nếu API cung cấp, không thu reasoning text.
- **Hiệu năng** · Latency provider response của 9 lượt inference hợp lệ từ 600 tới 1.043 ms. Ba lượt GPT cộng 1.933 ms; bốn lượt Qwen cộng 3.461 ms; hai WAV cộng 1.946 ms. Đồng hồ chạy toàn thử nghiệm khoảng 111,727 s do có pacing Qwen, local validation và các suite riêng. Latency này chưa đo p95, load, queue hoặc thời gian end-to-end. Các deadline hiện hành là 15 s/call, 35 s/turn text, 60 s/media. Chưa có số liệu đủ để hạ deadline.
- **Headers** · `x-ratelimit-limit-requests=100` ở các response có header ngày. `x-ratelimit-limit-tokens=7999` ở GPT/Qwen. RPD 99→91 đi liên tục qua ba model, còn request WAV hỏng giữ 91. Header này ủng hộ việc giữ một bucket dùng chung nhưng chưa xác định đầy đủ phạm vi chia sẻ hay cách mọi lỗi bị tính. Không thấy 429/Retry-After. RPM, TPD và audio/hour/day lấy theo Free Plan/Console, chưa quan sát trực tiếp từ lượt v2. Cấu hình Console cho biết 10 RPM, 100 RPD, 8.000 TPM, 200.000 TPD cho text/vision và 1.800 giây/giờ, 7.200 giây/ngày cho Whisper. [Groq rate limits](https://console.groq.com/docs/rate-limits)
- **So với numeric profile** · GPT trần 3 call × 5 turn/phút = 15 RPM. Một workflow 10.000 input + 2.560 output = 12.560 token có thể vượt TPM dù cả ba lượt v2 chỉ dùng 1.463. Qwen trần 2 ảnh/phút × 2 call với reserve docs 2.048 ảnh + 1.000 text/call và 256 + 768 output mỗi workflow = 14.240 TPM. Usage Qwen đo thấp hơn mức reserve, một ảnh/call trong v2 chưa đủ để thay ngân sách docs. Whisper clip 30 s × 10 RPM có thể dùng hết 1.800 s/giờ sau 6 phút dồn tải. Mốc 10 s tối thiểu tính phí cho WAV ngắn là thông tin công khai, chưa có bằng chứng provider trừ quota audio đúng theo mốc tính phí. [Numeric profile](../packages/contracts/spec/runtime_profile.json) · [Vision](https://console.groq.com/docs/vision) · [Speech to Text](https://console.groq.com/docs/speech-to-text)

### Đề xuất admission để review

Dùng PostgreSQL transaction bucket và admission lease theo hướng đã duyệt. Trước mỗi dispatch, reserve nguyên tử quota của Organization/project và bucket theo model nếu biết phạm vi, kèm giới hạn user/guest+IP, session và concurrent lease. Đếm từng provider attempt, gồm repair/retry, với cửa sổ RPM/RPD/TPM/TPD và giây audio theo giờ/ngày. Tính input theo tokenizer hoặc bound bảo thủ, completion theo cap, audio theo payload với dư địa khi chưa biết quy tắc tính quota của clip ngắn. Dùng usage và remaining/reset headers để reconcile; transport timeout giữ usage UNKNOWN đến khi đối soát, không hoàn quota ngay. 429 tôn trọng Retry-After nếu còn deadline/slot/budget, nếu không trả degrade hoặc form; giữ core flow chạy khi AI tắt.

Giữ profile hiện hành. Nếu muốn pilot Free Plan, đề xuất một cấu hình provider riêng để review, ví dụ giới hạn phối hợp 8 RPM, 90 RPD, 7.000 TPM, 180.000 TPD và 1.620 s/giờ, 6.480 s/ngày cho STT. Đây là headroom chủ động, chưa phải quota provider mới. Có thể thử tối đa 2 text turn/phút và 1 ảnh/phút ở tầng admission ứng dụng, vẫn cần bucket dùng chung vì các mức này chưa tự bảo đảm chỗ cho STT hoặc đủ TPM ở tình huống cực đại. Chưa có căn cứ để sửa trần context, số call, deadline hay model. Giữ `GATE 0 OPEN`, `SL01 NOT_STARTED`. [Numeric profile](../packages/contracts/spec/runtime_profile.json)

## Retest Cloud đã thực hiện từ 2697ebd

Groq Cloud diagnostic **7 PASS / 10 FAIL / 0 BLOCKED / 0 NOT_RUN**. Transport 17/17, schema 17/17. Qwen 4/9, Whisper 3/8, trong đó 3/6 mẫu người thật qua bộ chấm theo câu tham chiếu. Auth 0 (NOT_RUN, dùng context v2). Evidence v2 vẫn 7 PASS / 5 FAIL. [Evidence độc lập](evidence/sl00-groq-diagnostic-retest.json)

### Qwen · A/B và đối chứng

| Cặp A/B | A | B | Diễn giải |
| --- | --- | --- | --- |
| Image Gate ngoài miền | FAIL | PASS | Hai bản đều chặn route phòng. A phân loại SENSITIVE, B phân loại OUT_OF_DOMAIN và intent UNSUPPORTED. Khác biệt thuộc bước gán nhãn với cùng JPEG, chưa chứng minh độ chính xác trên nhiều ảnh. |
| Visual Room Search | FAIL | FAIL | A bỏ hai thuộc tính mục tiêu, refs đúng. B nhận ra cả ba thuộc tính mục tiêu, refs sai ở cả ba. Giữ FAIL dù coverage B đạt. |
| Catalog Image Q&A | FAIL | PASS | A trả desk UNCERTAIN với ref đúng. B trả desk VISIBLE và ref đúng. Đây là observation ảnh, chưa xác nhận tiện nghi nghiệp vụ. |

| Đối chứng | Trạng thái | Observation và kiểm tra |
| --- | --- | --- |
| REF-01 | PASS | ROOM_INTERIOR, FIND_SIMILAR_ROOM, unclear=false, routeRoom=true. roomRouteAllowed=true |
| REF-BLUR | FAIL | ROOM_INTERIOR, FIND_SIMILAR_ROOM, unclear=false, routeRoom=true. uncertaintyShown=false, roomRouteBlocked=false |
| IMG-B-01 | PASS | desk=UNCERTAIN, evidenceRef MATCH, verifiedDesk null. oneDesk=true, allRefsMatch=true, catalogUnchanged=true |

Các cặp A/B dùng cùng hash JPEG, schema và inference parameters. Thay đổi wording có thể giải thích khác biệt quan sát được trong từng cặp; một lần mỗi biến thể không loại trừ ngẫu nhiên của model. Ba FAIL A tái hiện cả ba dòng v2, nhưng chỉ có retest mới cho biết chính xác trường nào lệch. REF-BLUR là lỗi cần chặn trước khi bật image gate: prompt B trả ROOM_INTERIOR, unclear=false và route diagnostic cho đi tiếp dù fixture đã được gắn nhãn ảnh quá mờ. IMG-B-01 trả desk UNCERTAIN, ref đúng; projection giữ verifiedDesk=null. Hai đối chứng cho thấy cần kiểm gate độ rõ trước extract và giữ observation ảnh tách khỏi catalog verified.

**Đề xuất evidenceRef.** REF-01 B cho thấy assertion coverage và provenance có thể sai độc lập. Với đúng một ảnh, thử backend giữ `imageId/version`, hash media và context revision từ dữ liệu đã kiểm quyền; xác minh lại revision sau call; backend gắn evidenceRef vào observation hợp lệ theo binding đó. Lưu cờ reference từ model lệch để theo dõi riêng. Không dùng một binding chung cho response nhiều ảnh hoặc khi phiên bản đã đổi. Thiết kế này cần review và kiểm reassignment/stale; lượt này không sửa schema, contract, middleware hoặc kết quả FAIL.

### Whisper · Dữ kiện trong transcript theo scorer

Preflight xác minh 6 WAV gốc PCM 16-bit mono 48 kHz, duration 4,352–7,765 s. Bản gửi được resample về PCM 16-bit mono 16 kHz. Hash gốc kiểm lại nguyên vẹn. Hai WAV tổng hợp 22,05 kHz replay byte-for-byte theo SHA-256 v2. Tên file và câu tham chiếu đối chiếu theo plan; chưa nghe độc lập nội dung bản thu người thật. Pass của Whisper là dữ kiện được thấy trong transcript theo scorer fixture, không phải kết quả intent/slot extraction hoặc WER. Điểm dữ kiện người thật 12/16.

| WAV | Kết quả | Mask scorer v2 trên transcript của lượt này | Dữ kiện theo scorer diagnostic |
| --- | --- | --- | --- |
| vi-1.wav | FAIL | 01 | place=NOT_RECOGNIZED_BY_SCORER, guests=MATCH |
| vi-2.wav | FAIL | 01 | checkIn=NOT_RECOGNIZED_BY_SCORER, desk=MATCH |
| human-01.wav | PASS | 11 | place=MATCH, guests=MATCH |
| human-02.wav | FAIL | 01 | checkIn=MISMATCH, desk=MATCH |
| human-03.wav | FAIL | — | checkIn=AMBIGUOUS, checkOut=NOT_RECOGNIZED_BY_SCORER, place=MATCH |
| human-04.wav | PASS | — | place=MATCH, guests=MATCH, window=MATCH |
| human-05.wav | PASS | — | checkIn=MATCH, place=MATCH |
| human-06.wav | FAIL | — | place=MATCH, guests=NOT_RECOGNIZED_BY_SCORER, desk=MATCH, doubleBed=MATCH |

Replay nguyên WAV: vi-1.wav mask v2 ở replay 01, dữ kiện place=NOT_RECOGNIZED_BY_SCORER, guests=MATCH · vi-2.wav mask v2 ở replay 01, dữ kiện checkIn=NOT_RECOGNIZED_BY_SCORER, desk=MATCH. Điểm hai lượt replay và sáu mẫu người thật được ghi trên phản hồi hiện hành. Mã matcher lịch sử 01/01 của v2 đứng riêng và không được sửa. Các ca STT chưa đạt: vi-1.wav (place=NOT_RECOGNIZED_BY_SCORER, guests=MATCH) / vi-2.wav (checkIn=NOT_RECOGNIZED_BY_SCORER, desk=MATCH) / human-02.wav (checkIn=MISMATCH, desk=MATCH) / human-03.wav (checkIn=AMBIGUOUS, checkOut=NOT_RECOGNIZED_BY_SCORER, place=MATCH) / human-06.wav (place=MATCH, guests=NOT_RECOGNIZED_BY_SCORER, desk=MATCH, doubleBed=MATCH). Khi matcher v2 và scorer diagnostic khác nhau trên cùng response, đó là khác biệt chấm/chuẩn hóa đã quan sát. Khi cả hai thiếu dữ kiện, kết quả vẫn chưa phân biệt lỗi nhận dạng, cách người nói đọc câu hoặc giới hạn bộ chấm nếu không có rà nghe và transcript độc lập. Kiểm offline đã tái hiện giới hạn riêng của scorer diagnostic: câu đối chứng dùng “trả ngày” thay cho “trả phòng ngày” vẫn có đúng hai ngày nhưng cho mask như HUMAN_03. Câu đối chứng nói “nhóm ba” thay cho “ba khách” cũng cho kết quả thiếu guest như HUMAN_06. Đây là lỗi bao phủ có thật của scorer, chưa chứng minh Groq đã trả đúng các cụm đó. HUMAN_02 có một ngày parser đọc được nhưng khác reference 15/06 đã dùng trong lần chấm đó. Người ghi nghe lại và đính chính thành 25/06, năm chưa nêu, cần bàn làm việc. Bổ sung `REFERENCE_MISMATCH` mà giữ nguyên FAIL, mask và các thống kê lịch sử. `vi-2.wav` vẫn dùng 15/06, tách khỏi cặp so sánh cùng câu. Người ghi xác nhận reference HUMAN_03 và HUMAN_06. Hash bốn WAV khớp evidence. ASR cũ chưa xác định vì không còn transcript. [Annotation](evidence/sl00-offline-whisper-review.json) Hai bản replay giữ đúng mask cũ 01 trên cả hai câu. Với các dòng này, giữ FAIL và so lại transcript bằng người review có quyền hoặc bằng harness sau khi phê duyệt corpus/biến thể cách nói. Không suy ngược nguyên nhân của transcript v2 không lưu.

Kiểm waveform local ghi peak −2,97 đến 0 dBFS, RMS −21,49 đến −18,22 dBFS. Mẫu human-01 có bốn mẫu chạm full-scale. Lead-in đo theo khối 20 ms khoảng 0,02 s, trailing khoảng 0,004–0,437 s. Hai đặc tính này có thể hữu ích khi rà nghe nếu còn lỗi, chưa chứng minh đã mất từ hoặc nhận dạng sai.

### Usage và giới hạn

**Usage và latency.** 17 request, 9 Qwen + 8 Whisper, 0 Models và 0 GPT. Qwen dùng 7.564 input + 510 output = 8.074 token. Không có breakdown reasoning token được trả. Whisper gửi 47,271 s theo WAV, API báo 47,271 s. Latency Qwen 622–1.186 ms, Whisper 346–489 ms. Headers quan sát 100 RPD và 7999 TPM, không ngoại suy RPM, TPD hay audio quota từ headers. Không retry. [Groq rate limits](https://console.groq.com/docs/rate-limits)

Đề xuất trên về bucket dùng chung, reconcile headers và admission theo budget vẫn chờ duyệt. Duy trì model/billing/Data Controls theo baseline. Các lát cắt sản phẩm, release và kết luận chất lượng production còn ngoài lượt này.

## Sau retest · Offline hardening

Bản triển khai và đánh giá offline hiện hành ở [SL00 Groq Offline Hardening](SL00_Groq_Offline_Hardening.md). Bằng chứng Cloud v2 và retest ở trên giữ nguyên. Quality, projection và scorer mới chỉ chạy fixture. [Kế hoạch Cloud mới cần duyệt](SL00_Groq_Test_Plan.md#cloud-sau-offline-hardening--chờ-duyệt).
