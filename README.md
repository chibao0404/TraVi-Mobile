# TraVi Mobile — AI-Enabled Accommodation Booking App

TraVi Mobile là ứng dụng hỗ trợ người dùng tìm kiếm, so sánh và đặt phòng lưu trú dựa trên nhu cầu, ngân sách, thời gian và điều kiện chuyến đi.

Dự án tập trung xây dựng trải nghiệm đặt phòng minh bạch, giúp người dùng so sánh tổng chi phí cho cả kỳ lưu trú, kiểm tra chính sách hủy và quản lý các phương án đã lưu. AI Assistant được phát triển nhằm hỗ trợ tương tác bằng ngôn ngữ tự nhiên với dữ liệu và nghiệp vụ của hệ thống.

Hệ thống được xây dựng theo mô hình **TypeScript Monorepo**, sử dụng **React Native (Expo), NestJS, PostgreSQL, Prisma, Firebase Auth và pg-boss**.

**Team size:** 2 developers  
**Project period:** November 2026 – Present  
**Project status:** Actively in development

---

## 1. Application Preview

| Room Search | Room Details | Room Comparison |
| :---: | :---: | :---: |
| <img src="docs/evidence/sl02-polish/S01.png" width="215" alt="Room search"> | <img src="docs/evidence/sl02-polish/S03.png" width="215" alt="Room details"> | <img src="docs/evidence/sl02-polish/compare.png" width="215" alt="Room comparison"> |

*Ảnh chụp ứng dụng thực tế trên Android Emulator trong quá trình kiểm thử SL02. Giao diện tại các nhánh phát triển mới hơn có thể khác.*

[Interactive Figma Prototype](https://www.figma.com/design/8K1dUxi6mLrXEN6pxPFbUC?version-id=2434218251336150015&node-id=1-4) — Yêu cầu quyền truy cập.

---

## 2. Development Status

TraVi Mobile áp dụng quy trình phát triển tăng dần theo từng implementation slice, kết hợp đặc tả nghiệp vụ, tiêu chí nghiệm thu, kiểm thử và đánh giá sản phẩm.

Dự án hiện duy trì một nhánh tích hợp chính và hai nhánh phát triển song song.

| Branch | Development Scope | Status |
| --- | --- | --- |
| [main](https://github.com/chibao0404/TraVi-Mobile/tree/main) | Core accommodation workflows, identity, search, comparison, saved stays, booking và weather | Integrated baseline |
| [feat/sl06-gate2-completion](https://github.com/chibao0404/TraVi-Mobile/tree/feat/sl06-gate2-completion) | AI Assistant, natural language understanding, structured data retrieval, action planning và AI reliability | Active development |
| [feat/sl06-travel-planner](https://github.com/chibao0404/TraVi-Mobile/tree/feat/sl06-travel-planner) | Architecture refactoring, UI/UX improvements, expanded datasets, trip planning và assistant enhancements | Parallel development |

Các nhánh phát triển được duy trì độc lập để kiểm thử, đánh giá và tích hợp những thay đổi phù hợp trong các giai đoạn tiếp theo.

### Implementation Roadmap

| Slice | Scope | Status |
| --- | --- | --- |
| SL00 | Project foundation, infrastructure and compatibility | Completed with carry-overs |
| SL01 | Identity, application shell and user context | Integrated |
| SL02 | Accommodation catalog, search and comparison | Integrated |
| SL03 | Saved stays and context management | Integrated |
| SL04 | Quotation, booking and cancellation | Integrated |
| SL05 | Weather forecast and stay coverage | Integrated, review pending in remote checkpoint |
| SL06 | Natural language AI Assistant | In development |
| SL07–08 | Voice and image-assisted interactions | Planned in the core roadmap |
| SL09 | Tracking and notifications | Planned in the core roadmap |
| SL10 | Release verification | Planned |

> Gate 2 vẫn đang mở. Những cải tiến tại các feature branch chưa được xem là một phần của phiên bản tích hợp trên `main`. Android là môi trường kiểm thử chính; một số kiểm tra tương thích iOS vẫn còn tồn đọng.

Xem [Development Checkpoint](CHECKPOINT.md) để theo dõi trạng thái tích hợp và các giới hạn kiểm thử.

---

## 3. Key Features

### Accommodation Search & Comparison

- Tìm kiếm phòng theo địa điểm, thời gian, số lượng khách và ngân sách.
- Xem thông tin phòng, tiện nghi và chính sách hủy.
- So sánh các phương án lưu trú và tổng chi phí cho cả kỳ.
- Lưu và quản lý các phương án lưu trú.

### Identity & User Context

- Xác thực người dùng bằng Firebase Auth.
- Quản lý trạng thái phiên và ngữ cảnh tìm kiếm.
- Kiểm soát quyền sở hữu đối với dữ liệu cá nhân.
- Duy trì tính nhất quán của ngữ cảnh thông qua revision-based validation.

### Quotation & Booking

- Tạo báo giá dựa trên giá và tồn phòng được quản lý bởi backend.
- Xử lý yêu cầu đặt phòng có kiểm soát giao dịch đồng thời.
- Theo dõi trạng thái xác nhận, từ chối và hủy đặt phòng.
- Phục hồi yêu cầu khi kết nối mạng bị gián đoạn.

### Weather Integration

- Hiển thị dự báo thời tiết theo địa điểm và kỳ lưu trú.
- Phân biệt dữ liệu đầy đủ, dữ liệu thiếu và dữ liệu đã cũ.
- Sử dụng dữ liệu mô phỏng trong môi trường kiểm thử mặc định.

### AI Assistant — In Development

- Hiểu yêu cầu của người dùng bằng ngôn ngữ tự nhiên.
- Đề xuất hành động dựa trên ngữ cảnh và nhu cầu lưu trú.
- Truy xuất dữ liệu nghiệp vụ có cấu trúc từ database.
- Kiểm soát hành động, quyền thực hiện và tính hợp lệ của phản hồi AI.

### Parallel Development

Nhánh `feat/sl06-travel-planner` mở rộng sản phẩm với các hướng phát triển:

- Trip planning và saved trips.
- Mở rộng dữ liệu khách sạn, nhà hàng và địa điểm.
- Flash sales và contextual notifications.
- Cải tiến giao diện, điều hướng và trải nghiệm người dùng.
- Refactor backend theo domain modules và mobile theo feature modules.
- Mở rộng khả năng xử lý yêu cầu của AI Assistant.

Các nội dung này đang được phát triển và đánh giá độc lập, chưa tích hợp toàn bộ vào `main`.

---

## 4. System Architecture

### High-Level Architecture

TraVi Mobile sử dụng kiến trúc monorepo, phân tách mobile client, backend API, background worker và các shared packages.

```mermaid
flowchart TD
    Mobile["Mobile App<br/>React Native · Expo"]
    Auth["Firebase Auth"]
    API["Backend API<br/>NestJS"]
    DB[("PostgreSQL")]
    Worker["Background Worker<br/>pg-boss"]
    Shared["Shared Domain & API Contracts"]
    AI["LLM Providers<br/>SL06 · In Development"]

    Mobile -->|Authentication| Auth
    Mobile -->|REST API · ID Token| API
    API -->|Prisma ORM| DB
    DB -->|Transactional Outbox| Worker
    Worker -->|Booking State Updates| DB
    API -->|State Invalidation · Socket.IO| Mobile
    Shared -.-> Mobile
    Shared -.-> API
    API -.-> AI
```

Backend chịu trách nhiệm quản lý dữ liệu nghiệp vụ, giá, tồn phòng, quyền truy cập và trạng thái giao dịch. Mobile client tập trung vào tương tác người dùng và đồng bộ trạng thái.

### AI Assistant Architecture — SL06

Kiến trúc mục tiêu đang được đánh giá sử dụng hai lớp AI với backend đóng vai trò kiểm soát trung tâm.

```mermaid
flowchart TD
    Input["Natural Language Input"]
    Planner["AI Planner<br/>Intent & Action Planning"]
    Validator["Backend Validation<br/>Schema · Permissions · Business Rules"]
    Retrieval["Structured Data Retrieval"]
    DB[("PostgreSQL")]
    Composer["AI Composer<br/>Grounded Response"]
    Output["Output Validation<br/>Schema & Data Integrity"]
    UI["Mobile UI"]

    Input --> Planner
    Planner --> Validator
    Validator --> Retrieval
    Retrieval <--> DB
    Retrieval --> Composer
    Composer --> Output
    Output --> UI
```

AI Planner phân tích ngữ nghĩa và đề xuất hành động. Backend kiểm tra tính hợp lệ, quyền thực hiện và truy xuất dữ liệu liên quan trước khi cung cấp context cho AI Composer.

Phản hồi cuối cùng tiếp tục được kiểm tra trước khi hiển thị trên giao diện.

Hướng triển khai hiện tại sử dụng retrieval trên dữ liệu có cấu trúc, chưa sử dụng vector database hoặc embeddings. Kiến trúc đang được đánh giá offline trước khi hoàn tất tích hợp và nghiệm thu.

---

## 5. Key Engineering Highlights

### Transactional Booking & Concurrency Control

Sử dụng PostgreSQL transactions và row-level locking để kiểm tra, cập nhật tồn phòng trong quá trình đặt phòng đồng thời.

Booking, inventory reservation, idempotency result và outbox event được xử lý trong cùng transaction nhằm bảo vệ tính nhất quán dữ liệu.

### Idempotency & Request Recovery

Các yêu cầu đặt phòng sử dụng idempotency key nhằm hạn chế việc tạo giao dịch trùng lặp khi người dùng gửi lại yêu cầu hoặc gặp lỗi kết nối.

Mobile lưu thông tin tối thiểu của yêu cầu đang xử lý để hỗ trợ kiểm tra và gửi lại có kiểm soát.

### Transactional Outbox & Background Processing

Transactional Outbox kết hợp pg-boss để xử lý các tác vụ booking bất đồng bộ.

Cơ chế lease, kiểm tra phiên bản trạng thái và xử lý yêu cầu trùng được sử dụng nhằm duy trì tính nhất quán trong quá trình xử lý nền.

### Context Consistency & Access Control

Backend kiểm tra quyền sở hữu dữ liệu và revision của ngữ cảnh trước khi thực hiện các thay đổi liên quan đến kỳ lưu trú hoặc booking.

Firebase Auth cung cấp thông tin xác thực, trong khi backend chịu trách nhiệm kiểm soát quyền nghiệp vụ.

### Contract-Driven Integration

Các shared packages và API contracts được sử dụng để duy trì tính nhất quán giữa mobile client và backend.

OpenAPI, domain definitions và test fixtures hỗ trợ quá trình phát triển, kiểm thử và xác minh tích hợp.

### AI Reliability & Guardrails — In Development

AI Assistant được phát triển theo hướng phân tách trách nhiệm giữa language understanding, action planning, data retrieval và response composition.

Các cơ chế kiểm soát đang được đánh giá bao gồm:

- Structured outputs và schema validation.
- Action allowlists và authorization checks.
- Grounding phản hồi trên dữ liệu nghiệp vụ.
- Offline evaluation trước khi tích hợp.
- User confirmation đối với các hành động thay đổi nghiệp vụ.

---

## 6. Tech Stack

| Layer | Technologies |
| --- | --- |
| Programming Language | TypeScript |
| Mobile | React Native, Expo, Expo Router |
| Backend | Node.js, NestJS, RESTful APIs |
| Database & ORM | PostgreSQL, Prisma |
| Authentication | Firebase Auth, Firebase Auth Emulator |
| Background Processing | pg-boss, Transactional Outbox |
| Real-Time Communication | Socket.IO |
| AI Integration | Groq SDK, LLM Integration, Structured Data Retrieval |
| API Documentation | OpenAPI |
| Testing | Jest, React Native Testing Library, Node.js Test Runner |
| Development & Infrastructure | pnpm Workspace, Docker Compose, GitHub Actions |

---

## 7. Project Structure

Cấu trúc monorepo hiện tại trên nhánh `main`:

```text
TraVi-Mobile/
├── apps/
│   ├── mobile/          # React Native / Expo application
│   ├── api/             # NestJS backend
│   └── worker/          # Background job processing
├── packages/
│   ├── domain/          # Shared domain definitions
│   ├── contracts/       # API contracts and schemas
│   ├── design-tokens/   # Shared design system resources
│   └── test-fixtures/   # Shared testing data
├── infra/
│   ├── prisma/          # Database schema and migrations
│   └── compose.yaml     # Local database infrastructure
├── docs/                # Specifications and technical evidence
├── scripts/             # Development and verification scripts
├── .github/workflows/   # CI configurations
├── AGENTS.md            # AI-assisted development instructions
├── CHECKPOINT.md        # Development status
├── CONTRIBUTING.md      # Contribution guidelines
├── pnpm-workspace.yaml
└── README.md
```

Nhánh phát triển `feat/sl06-travel-planner` đang áp dụng cách tổ chức backend theo domain modules và mobile theo feature modules nhằm cải thiện khả năng bảo trì khi dự án mở rộng.

---

## 8. Development Methodology

TraVi Mobile áp dụng **AI-Assisted, Spec-Driven Development** kết hợp phát triển tăng dần theo từng implementation slice.

```mermaid
flowchart LR
    A["Requirements"] --> B["Specification"]
    B --> C["Implementation"]
    C --> D["Automated Verification"]
    D --> E["Human Acceptance"]
    E --> F["Refinement"]
    F --> G["Update Source of Truth"]
    G --> A
```

Quy trình phát triển bao gồm:

- Xác định product requirements và technical decisions.
- Xây dựng specification và acceptance criteria cho từng slice.
- Triển khai dựa trên tài liệu và instructions đã thống nhất.
- Kiểm thử tự động và đánh giá sản phẩm trực tiếp.
- Tinh chỉnh implementation và cập nhật source of truth.
- Tích hợp các thay đổi thông qua feature branches và Pull Requests.

Các công cụ AI được sử dụng để hỗ trợ phân tích, đặc tả, implementation, debugging và testing. Quyết định kỹ thuật và nghiệm thu sản phẩm vẫn được kiểm soát bởi thành viên phát triển.

**Development Documentation:**

- [Implementation Backlog](docs/Implementation_Backlog.csv)
- [Development Checkpoint](CHECKPOINT.md)
- [Agent Engineering Standards](docs/Agent_Engineering_Standards.md)
- [Documentation Index](docs/README.md)
- [Contribution Guidelines](CONTRIBUTING.md)

---

## 9. Getting Started

### Prerequisites

- Git
- Node.js 24.18.x
- pnpm 11.25.0
- PowerShell 7 — Windows reference environment
- PostgreSQL 18.3 hoặc Docker
- Android Studio, JDK và Android Emulator

Ứng dụng sử dụng native Firebase modules nên cần Expo development build thay vì chỉ sử dụng Expo Go.

### Clone Repository

```powershell
git clone https://github.com/chibao0404/TraVi-Mobile.git
cd TraVi-Mobile
pnpm install --frozen-lockfile --strict-peer-dependencies
```

### Build & Type Checking

Sử dụng môi trường local độc lập. Tham khảo `.env.example` để thiết lập biến môi trường.

```powershell
$env:DATABASE_URL='postgresql://127.0.0.1:55432/ie307_sl00_dev'
pnpm --dir apps/api exec prisma generate
Remove-Item Env:DATABASE_URL

pnpm build
pnpm check:mobile
```

URL trên chỉ phục vụ bước sinh Prisma Client, không thay thế cấu hình kết nối database thực tế.

### Running the Application

Tham khảo [Local Development Runbook](docs/Local_Runbook.md) để:

1. Khởi tạo PostgreSQL local và database migrations.
2. Khởi động Firebase Auth Emulator.
3. Khởi động NestJS API và background worker.
4. Chuẩn bị Expo development client.
5. Chạy ứng dụng trên Android Emulator.

Để trải nghiệm phiên bản SL06 đang phát triển, tham khảo [Android Getting Started — SL06](https://github.com/chibao0404/TraVi-Mobile/blob/feat/sl06-gate2-completion/docs/Getting-Started.md).

---

## 10. Testing & Quality Assurance

Dự án kết hợp nhiều lớp kiểm thử:

- TypeScript type checking.
- API and integration tests.
- PostgreSQL transaction and concurrency tests.
- Mobile component and state management tests.
- API contract validation.
- Android Emulator product walkthroughs.
- AI offline evaluation — SL06 development.

Một số lệnh kiểm tra cơ bản trên `main`:

```powershell
pnpm build
pnpm check:mobile
pnpm test:adapters
pnpm smoke:db:windows

node scripts/sl00-ci/contracts.mjs
```

Xem [Local Development Runbook](docs/Local_Runbook.md) và [Development Checkpoint](CHECKPOINT.md) để biết phạm vi và kết quả kiểm thử đã được ghi nhận.

GitHub Actions được cấu hình cho fixture-based verification trên cả repository public và private. Workflow CI chạy trên Pull Requests nội bộ hướng tới `main`, không sử dụng live provider credentials và không thực hiện native build hay deployment.

---

## 11. Limitations & Future Development

- AI Assistant vẫn đang được phát triển và đánh giá chất lượng.
- Các cải tiến từ những nhánh song song chưa được tích hợp toàn bộ.
- Một số kiểm tra trên iOS và thiết bị thực tế chưa hoàn tất.
- Môi trường mặc định sử dụng dữ liệu mô phỏng và Auth Emulator.
- Booking workflows phục vụ mục đích mô phỏng nghiệp vụ, không kết nối giao dịch lưu trú thực tế.

Dự án được phát triển trong khuôn khổ đồ án IE307 tại UIT, với mục tiêu thực hành Fullstack Mobile Engineering, AI Integration và quy trình phát triển phần mềm có kiểm soát.

Việc sử dụng và phân phối lại tài nguyên, dữ liệu và thiết kế cần tuân thủ quyền sử dụng của từng nguồn.
