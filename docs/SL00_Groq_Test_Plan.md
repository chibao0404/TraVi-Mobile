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
