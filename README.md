<p align="center">
  <img src="https://nestjs.com/img/logo-small.svg" width="90" alt="NestJS Logo" />
</p>

<h1 align="center">NEET Advisor Portal Backend API</h1>

<p align="center">
  Robust, scalable, and high-performance NestJS backend powering the NEET Advisor Portal mobile and web applications.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/TypeScript-ESM-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PostgreSQL-TypeORM-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-ioredis-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/Cloudflare-R2%20Storage-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare R2" />
  <img src="https://img.shields.io/badge/Vitest-Unit%20Tests-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Oxlint-Fast%20Linting-orange" alt="Oxlint" />
</p>

---

## 📋 Overview

The **NEET Advisor Portal API** provides identity verification, multi-device session control, role-based access management, video library streaming, college & historical cutoff exploration, counseling insights analytics, cross-device choice list building, structured HTTP logging, and automated lead generation for NEET UG/PG medical counseling. Built on NestJS 12 (ESM) and TypeORM with PostgreSQL, Redis, Cloudflare R2, and AdminJS (local dev), all REST endpoints are served under `/api/v1`.

---

## ✨ Key Features

- 🔐 **OTP-Based Mobile Authentication**
  - Phone number verification using 6-digit cryptographic OTPs with SHA-256 hashing.
  - Brute-force protection: 5-attempt lockout and 60-second resend cooldown via Redis.
  - Development convenience: OTP returned in API response only when `NODE_ENV !== 'production'`.

- 📱 **Multi-Device Session & Token Management**
  - Strict maximum of **3 active devices** per user with pessimistic locking to prevent concurrency race conditions.
  - Dual JWT architecture: Short-lived Access Token (15m) + Long-lived Refresh Token (30d).
  - Atomic refresh token rotation with cryptographic hash validation.
  - Device platform tracking (`android`, `ios`, `web`) with remote single and multi-device logout capabilities.

- ⚡ **High-Performance Redis Session Caching**
  - Sub-millisecond O(1) in-memory session verification in `JwtAuthGuard`.
  - Eliminates redundant PostgreSQL queries on every authenticated request, reducing database authorization load by ~95%.
  - Instant session invalidation on single or multi-device logout.

- 🎥 **Cloudflare R2 Video Library & Sectioned Catalog**
  - **Presigned Upload Architecture**: Admins upload video and thumbnail files directly to Cloudflare R2 via AWS Signature V4 presigned PUT URLs.
  - **Automatic Course-Based Scoping**: In `GET /api/v1/videos` and `GET /api/v1/videos/sections`, regular students automatically receive videos scoped to their assigned course (`UG` / `PG`), with optional query filters (`session`, `category`, `language`, `counsellingType`, `isPremium`, `search`).
  - **Sectioned Home Feed**: `GET /api/v1/videos/sections` groups videos under `"Latest"` and each active category with formatted `HH:MM:SS` durations.
  - **Strict Catalog Reference Validation**: `POST /api/v1/videos` requires all 5 reference fields (`course`, `language`, `session`, `category`, `counsellingType`) and verifies they exist and are active in their lookup tables.
  - **Admin Lookup Management**: Dedicated `GET` and `POST` Admin APIs for `/courses`, `/languages`, `/sessions`, `/categories`, and `/counselling-types`.

- 🏥 **Colleges, Seat Matrix & Closing Ranks Explorer**
  - Normalized catalog modeling `colleges`, `college_seats` (Course × Program × CounsellingType × Quota, tuition/hostel fees, fee/stipend/bond remarks, `deductionDetails`, 3-year stipends, `courseType`/`degreeType`, `isOpenState`), and `closing_ranks` (Session × Round × Category, `rankType`, `stateId`, `openingRank`, `closingRank`, `closingScore`, `displayCount`).
  - Course-scoped `GET /api/v1/colleges` & `GET /api/v1/colleges/:id`, plus `GET /api/v1/cutoffs` with `userRank` scan window (`0.5x–1.5x`).
  - Bulk college/cutoff ingestion via `POST /api/v1/colleges/import` (`.csv` / `.xlsx`) supporting both horizontal (`round1`–`round5`, `stray`) and legacy single-round rows, with a ready-to-use sample file at [`colleges-dummy-data.csv`](./colleges-dummy-data.csv).

- 📊 **Counseling Insights & Analytics Engine**
  - Dedicated `/api/v1/insights` module powering four concrete reports: **Allotments** (`/insights/allotments`), **Closing Ranks** (`/insights/closing-ranks`), **Seat Matrix** (`/insights/seat-matrix`), and **Fee, Stipend & Bond** (`/insights/fees-stipend-bond`).
  - Course-scoped filter metadata & live facet search (`GET /api/v1/insights/filters`) plus drill-down detail view (`GET /api/v1/insights/:report/:recordId`).
  - Admin CSV/XLSX bulk upload (`POST /api/v1/insights/import`, auto-detected or `?type=allotments|seat-matrix`) backed by [`insights-allotments-dummy-data.csv`](./insights-allotments-dummy-data.csv) and [`insights-seat-matrix-dummy-data.csv`](./insights-seat-matrix-dummy-data.csv).
  - See full contract in [`docs/insights-api.md`](./docs/insights-api.md).

- 🧭 **Explore Directories & Counselling Home (`/institutes`, `/explore/courses`, `/universities`, `/counsellings`)**
  - **Institutes Explorer (`/api/v1/institutes`)**: Institute-deduplicated directory with multi-select filters, sort modes (`fee_asc`/`fee_desc`/`beds_desc`), profile overview & previews, course-grouped closing ranks (`AIR` & `STATE_RANK`), and detailed fee/hostel/stipend/bond/deductions sheets (`updatedFor`).
  - **Courses Directory (`/api/v1/explore/courses`)**: Flat searchable specialty catalog (`clinicalType[]`, `degreeType[]`, `degreeTerm[]`) mounted cleanly without breaking Admin `UG/PG` `/api/v1/courses`.
  - **Universities Explorer (`/api/v1/universities`)**: Searchable university catalog, filter options, profile metadata, and associated institutes reusing the `/institutes` summary contract.
  - **Counsellings Directory & Home (`/api/v1/counsellings`)**: Reuses stable `CounsellingType` IDs for directory filters, official links, compact previews, quotas, timeline/events, announcements, and per-user notification toggles.
  - See full contract in [`docs/explore-api.md`](./docs/explore-api.md).

- 🧰 **Explore Tools Suite (`/allotment-mapping`, `/rank-scan`, `/seat-increases`, `/merit-lists`)**
  - **Allotment Mapping (`/api/v1/allotment-mapping`)**: Counselling/session/round options, merit-list availability state, candidate allotment rows with cross-counselling `mappings[]`, rank/status filters, and saved filter presets.
  - **Rank Scan (`/api/v1/rank-scan`)**: Multi-filter rank explorer (`aiRank`, `stateRank`, `round`, admission/joined statuses, institute/course filters) and saved presets.
  - **Seat Increases (`/api/v1/seat-increases`)**: Session-scoped seat addition tracker (`fromSeats`, `toSeats`, `increase`, `totalSeatIncrease`) and saved presets.
  - **Merit Lists (`/api/v1/merit-lists`)**: Cascading `listType` → `counselling` → `session` → `round` discovery, `categoryMatch=any|all`, marks/rank filtering, and deterministic sorting.
  - Admin CSV/XLSX bulk upload endpoints with sample files (`tools-allotments-dummy-data.csv`, `tools-seat-increases-dummy-data.csv`, `tools-merit-list-dummy-data.csv`). See [`docs/tools-api.md`](./docs/tools-api.md).

- 📚 **Explore Resources (`/resources`)**
  - **Resources Directory (`/api/v1/resources`)**: Dynamic session tabs (`/sessions` newest-first), ordered resource sets (`/sets?session=2026`), grouped & ungrouped plain-text detail entries with paired external links (`/sets/:setId`), Admin CRUD, and `.csv`/`.xlsx` bulk upload (`POST /api/v1/resources/import`, sample at [`resources-dummy-data.csv`](./resources-dummy-data.csv)). See [`docs/resources-api.md`](./docs/resources-api.md).

- 🖼️ **Hybrid Media Upload System (`/api/v1/media`)**
  - Automatic routing based on file type: **Images / Thumbnails / Icons** upload to **Cloudinary**, while **Videos, PDFs & Heavy Docs** upload to **Cloudflare R2** (`POST /api/v1/media/upload`, `POST /api/v1/media/upload-url`, `DELETE /api/v1/media`). See [`docs/media-api.md`](./docs/media-api.md).

- 📋 **Personalized Choice Lists, Counselling Preferences & Cross-Device Sync**
  - Persists user choice lists (`choice_lists` + ordered `choice_list_items`), filter presets (`choice_list_filter_presets`), item issue reports (`choice_item_error_reports`), and user counselling preferences (`user_counselling_preferences`) in PostgreSQL keyed by `userId`.
  - Explicit transactional save/sync (`PUT /api/v1/choice-lists/:id/save` and `PATCH /api/v1/choice-lists/:id`) with optimistic `version` conflict protection (`409 Conflict` on stale multi-device writes).
  - **Auto-Generate (`POST /api/v1/choice-lists/auto-generate`)** & **Eligible Choice Options (`GET /api/v1/counselling-types/:counsellingTypeId/choice-options`)**: Builds a `DREAM → REALISTIC → SAFE` starter list filtered by course, domicile/open-state eligibility, and max annual budget.
  - Supports inline item edits (`PATCH /choice-lists/:id/items/:itemId`), item error reporting, drag-and-drop reorder, duplication across rounds, advisor-assigned reviewed lists, saved filter presets, and `.xlsx` export via `ExcelJS`.

- 🧾 **Structured Request Logging & Global Exception Handling**
  - `RequestContextMiddleware` attaches `x-request-id` correlation IDs and request timestamps.
  - `HttpLoggingInterceptor` logs `[requestId] METHOD URL STATUS - durationMs (user: userId)` for HTTP requests.
  - `AllExceptionsFilter` centralizes error logging (`warn` for 4xx, `error` with stack for 5xx) and returns standardized JSON error payloads.

- 🖥️ **Local TypeORM Admin UI (`/admin`)**
  - Built-in AdminJS panel (`src/modules/admin-ui/`) mounted at `/admin` when `NODE_ENV !== 'production'` (disable anytime via `ENABLE_ADMIN_UI=false`), adapting all loaded TypeORM entities without altering existing entity classes.

- 👥 **User Management, Bulk Import & Lead Capture**
  - RBAC (`ADMIN`, `USER`), paginated user listing, and chunked `.xlsx`/`.csv` bulk user import (`POST /api/v1/users/import`) with batch course resolution.
  - Unregistered login attempts are captured as `ContactRequest` (`pending`) with automated Nodemailer SMTP alerts to managers.

- 🔔 **Notifications, External App Sync & Device Security Alerts**
  - **External App Webhook (`POST /api/v1/notifications/external`)**: Ingests notifications pushed from external/sister apps using `x-api-key` verification and `externalId` idempotency.
  - **Device Security Alerts**: Automatically notifies the user's account when a new device logs in (`DEVICE_ADDED`), a device logs out/is removed (`DEVICE_REMOVED`), or a 4th device is blocked (`DEVICE_LIMIT_BLOCKED`).
  - **Advisor Choice-List & Video Upload Alerts**: Notifies the target student whenever an Admin/Advisor assigns a reviewed choice list (`CHOICE_LIST`), and notifies course-matching students whenever an Admin uploads a new video (`VIDEO_ADDED`).
  - **Strict Isolation & Cross-Device Read Sync**: Personal notifications are scoped to `targetUserId`; broadcasts match `course` & `state` (`createdAt >= user.createdAt`), with `user_notification_reads` tracking per-user read status and live updates over SSE (`GET /api/v1/notifications/stream`).

---

## 🛠️ Tech Stack

| Technology | Purpose |
| :--- | :--- |
| **[NestJS 12](https://nestjs.com/)** | Progressive TypeScript backend framework (ESM) |
| **[PostgreSQL](https://www.postgresql.org/)** | Primary relational database |
| **[TypeORM](https://typeorm.io/)** | Object-Relational Mapper & migration management |
| **[Redis](https://redis.io/) (`ioredis`)** | In-memory session cache, OTP storage & attempt counters |
| **[Cloudflare R2](https://www.cloudflare.com/developer-platform/r2/)** | S3-compatible object storage with zero egress fees for videos & thumbnails |
| **[@nestjs/jwt](https://docs.nestjs.com/security/authentication)** | JSON Web Token issuance and verification |
| **[ExcelJS](https://github.com/exceljs/exceljs) & [csv-parse](https://csv.js.org/)** | Spreadsheet/CSV bulk import parsing & `.xlsx` choice list export |
| **[AdminJS](https://adminjs.co/) (`@adminjs/nestjs`, `@adminjs/typeorm`)** | Local-only TypeORM database admin panel mounted at `/admin` |
| **[Nodemailer](https://nodemailer.com/)** | SMTP email client for manager notifications |
| **[Vitest](https://vitest.dev/)** | High-speed unit and integration testing runner |
| **[Oxlint](https://oxc.rs/)** | High-performance linter |

---

## 📁 Project Structure

```text
docs/
├── choice-list-architecture.md        # Choice list & cross-device sync architecture spec
├── colleges-and-choice-lists-api.md   # Complete Colleges, Cutoffs & Choice Lists API guide
├── explore-api.md                     # Explore (Institutes, Courses, Universities, Counsellings) API guide
├── insights-api.md                    # Complete Counseling Insights & Analytics API guide
├── media-api.md                       # Hybrid Media Upload (Cloudinary + Cloudflare R2) API guide
├── resources-api.md                   # Explore Resources (Sessions, Sets & Entries) API guide
└── tools-api.md                       # Explore Tools (Allotment Mapping, Rank Scan, Seat Increases, Merit Lists) guide
colleges-dummy-data.csv                # Sample CSV for POST /api/v1/colleges/import
insights-allotments-dummy-data.csv     # Sample CSV for POST /api/v1/insights/import?type=allotments
insights-seat-matrix-dummy-data.csv    # Sample CSV for POST /api/v1/insights/import?type=seat-matrix
resources-dummy-data.csv               # Sample CSV for POST /api/v1/resources/import
tools-allotments-dummy-data.csv        # Sample CSV for POST /api/v1/allotment-mapping/import
tools-seat-increases-dummy-data.csv    # Sample CSV for POST /api/v1/seat-increases/import
tools-merit-list-dummy-data.csv        # Sample CSV for POST /api/v1/merit-lists/import

src/
├── app.controller.ts                  # Root healthcheck controller (/api/v1)
├── app.module.ts                      # Application root module (middleware, global interceptor & filter)
├── data-source.ts                     # TypeORM CLI DataSource configuration (33 entities)
├── main.ts                            # Bootstrap entry point (/api/v1 prefix, CORS, ValidationPipe, LogLevel)
├── common/
│   ├── constants/                     # Role constants (ADMIN, USER)
│   ├── decorators/                    # Custom decorators (@Roles)
│   ├── enums/                         # Enums & constants (Course: UG, PG)
│   ├── filters/                       # Global exception filter (AllExceptionsFilter)
│   ├── guards/                        # Route guards (RolesGuard)
│   ├── interceptors/                  # HTTP request logging interceptor (HttpLoggingInterceptor)
│   ├── middleware/                    # Request correlation ID & timing middleware (RequestContextMiddleware)
│   └── utils/                         # Shared lookup validation & creation helpers
├── database/
│   └── migrations/                    # 19 PostgreSQL schema, seed & index migrations
├── mail/
│   ├── mail.module.ts                 # Nodemailer module configuration
│   └── mail.service.ts                # Email dispatch to managers
├── sms/
│   ├── sms.module.ts                  # SMS / WhatsApp OTP delivery module
│   └── sms.service.ts                 # OTP message dispatch service
├── redis/
│   ├── redis.module.ts                # Global Redis module
│   └── redis.service.ts               # Redis client wrapper with retry strategy
└── modules/
    ├── admin-ui/                      # Local-only AdminJS panel (/admin) & TypeORM adapter helper
    ├── auth/                          # Authentication (OTP, JWT, Refresh Token, JwtAuthGuard)
    ├── categories/                    # Video categories CRUD (Admin GET/POST, slug resolution)
    ├── choice-lists/                  # Choice lists, filter presets, item error reports & xlsx export
    │   ├── dto/                       # Create/Save/AutoGenerate/Reorder/Duplicate/Assign/Preset DTOs
    │   ├── entities/                  # ChoiceList, ChoiceListItem, ChoiceItemErrorReport, ChoiceListFilterPreset
    │   ├── utils/                     # Chance tagging (DREAM/REALISTIC/SAFE) & eligibility rules
    │   ├── choice-lists.controller.ts
    │   ├── choice-lists.module.ts
    │   └── choice-lists.service.ts
    ├── colleges/                      # Colleges, seat matrix, cutoffs & bulk CSV/XLSX import
    │   ├── constants/                 # InstituteType, CounsellingRound, CandidateCategory, etc.
    │   ├── dto/                       # CreateCollege/Seat/Cutoff & QueryColleges/Cutoffs DTOs
    │   ├── entities/                  # College, CollegeSeat, ClosingRank
    │   ├── utils/                     # CSV/XLSX parser for college/cutoff bulk import
    │   ├── colleges.controller.ts
    │   ├── cutoffs.controller.ts
    │   ├── colleges.module.ts
    │   └── colleges.service.ts
    ├── contact-requests/              # Lead capture for unregistered login attempts
    ├── counselling-types/             # Counselling types, user preferences & choice options catalog
    │   ├── dto/                       # CreateCounsellingTypeDto, UpsertCounsellingPreferenceDto, QueryChoiceOptionsDto
    │   ├── entities/                  # CounsellingType, UserCounsellingPreference
    │   ├── counselling-types.controller.ts
    │   ├── counselling-types.module.ts
    │   └── counselling-types.service.ts
    ├── counsellings/                  # Explore counsellings home, quotas, timeline/events, announcements & notif prefs
    ├── courses/                       # Admin courses management (UG/PG tracks)
    ├── explore-courses/               # Explore medical courses directory (/api/v1/explore/courses)
    ├── health/                        # Server health, status, liveness & readiness probes (/health, /status)
    ├── insights/                      # Counseling insights reports, facets, detail view & bulk import
    │   ├── dto/                       # QueryInsightsDto, QueryInsightsFiltersDto, QueryInsightsDetailDto
    │   ├── entities/                  # SeatAllotment, SeatMatrix
    │   ├── filters/                   # InsightsExceptionFilter
    │   ├── utils/                     # CSV/XLSX parser for allotments & seat-matrix bulk import
    │   ├── insights.controller.ts
    │   ├── insights.module.ts
    │   └── insights.service.ts
    ├── institutes/                    # Explore institutes directory, closing-rank matrix & fee detail sheets
    ├── languages/                     # Video languages (Admin GET/POST)
    ├── media/                         # Hybrid Media upload & routing (Cloudinary images + R2 videos/PDFs)
    ├── notifications/                 # Notifications, external app webhook, SSE stream & read tracking
    ├── resources/                     # Explore Resources (sessions, sets, grouped/ungrouped entries & CSV import)
    │   ├── constants/                 # NotificationSource & NotificationType constants
    │   ├── dto/                       # Query, Admin & External Webhook notification DTOs
    │   ├── entities/                  # Notification & UserNotificationRead entities
    │   ├── guards/                    # ExternalApiKeyGuard (x-api-key timingSafeEqual)
    │   ├── notifications.controller.ts
    │   ├── notifications.module.ts
    │   └── notifications.service.ts
    ├── sessions/                      # Counseling sessions (Admin GET/POST)
    ├── storage/                       # Cloudflare R2 S3 storage client & AWS SigV4 presigner
    ├── tools/                         # Allotment Mapping, Rank Scan, Seat Increases & Merit Lists APIs
    ├── universities/                  # Explore universities directory, filters & associated institutes
    ├── user-devices/                  # Device tracking & multi-device limit enforcement
    ├── users/                         # User profiles & bulk Excel/CSV ingestion
    └── videos/                        # Video catalog, sectioned feeds, saved videos, filters & R2 presigning
        ├── dto/                       # CreateVideoDto, QueryVideosDto, QueryVideoSectionsDto, UploadUrlDto
        ├── entities/                  # Video entity (relational indexes)
        ├── videos.controller.ts       # Video endpoints (upload-url, CRUD, sections, filters)
        ├── videos.module.ts           # Videos module bundle
        └── videos.service.ts          # Video business logic & strict reference validation
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** `>= 20.x`
- **PostgreSQL** `>= 14.x`
- **Redis** `>= 6.x`
- **Cloudflare Account** (with R2 enabled)

### 1. Installation

```bash
# Clone the repository
git clone <repository-url>
cd Neet_Advisor_Protal_App

# Install dependencies
npm install
```

### 2. Environment Configuration

Create a `.env` file in the root directory by copying `.env.example`:

```bash
cp .env.example .env
```

Configure your environment variables:

```ini
# Application
NODE_ENV=development
PORT=3000
CORS_ORIGIN=*
# Optional: set to false to disable local AdminJS UI at /admin
# ENABLE_ADMIN_UI=false

# PostgreSQL Database
DATABASE_URL=postgresql://postgres:password@localhost:5432/neet_advisor_db

# Redis
REDIS_URL=redis://127.0.0.1:6379

# JWT Secrets & Expirations
JWT_ACCESS_SECRET=your_jwt_access_secret_key
JWT_REFRESH_SECRET=your_jwt_refresh_secret_key
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d

# Cloudflare R2 Storage (S3-Compatible — Videos, PDFs & Heavy Docs)
R2_ACCOUNT_ID=your_cloudflare_account_id
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_BUCKET_NAME=neet-advisor-media
R2_PUBLIC_URL=https://pub-yourhash.r2.dev

# Cloudinary Storage (Images, Thumbnails, Icons & Banners)
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
CLOUDINARY_BASE_FOLDER=neet-advisor

# SMTP Configuration (Nodemailer)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_specific_password
SMTP_FROM=no-reply@neetadvisor.com
MANAGER_EMAILS=manager@neetadvisor.com

# External SMS OTP Provider (ProactiveSMS / DLT)
OTP_URL=https://www.proactivesms.in/sendsms.jsp
OTP_USER=your_otp_username
OTP_PASSWORD=your_otp_password
OTP_SENDER_ID=NEETMH
OTP_ENTITY_ID=your_dlt_entity_id
OTP_TEMP_ID=your_dlt_template_id
# Optional DLT template override ({otp} or {#var#})
OTP_MESSAGE_TEMPLATE="{otp} is the OTP to login to the NEET ADVISOR E-Panel. OTP is valid for 10 minutes. To prevent fraud, do not share it with anyone.\nRegards,\nNEET ADVISOR"

# External Application Webhook Secret (POST /api/v1/notifications/external)
EXTERNAL_NOTIFICATION_API_KEY=your_external_notification_secret_key
```

### 3. Run Database Migrations

```bash
# Run all pending migrations
npm run migration:run

# Show migration status
npm run migration:show

# Revert the last applied migration
npm run migration:revert
```

### 4. Start the Application

```bash
# Development mode (with live reload)
npm run start:dev

# Debug mode
npm run start:debug

# Production build & start
npm run build
npm run start:prod
```

---

## 📡 API Reference

> **Base Prefix:** All API routes are served under `/api/v1` (for example, `POST /api/v1/auth/send-otp`, `GET /api/v1/videos`, `GET /api/v1/choice-lists`). Local TypeORM AdminJS UI (when enabled) remains at `/admin`.

### 🩺 Health & Status (`/health`, `/status`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Checks PostgreSQL, Redis, uptime, and memory usage (`200 OK` if healthy, `503` if degraded). |
| `GET` | `/status` | Public | Alias for `/health` returning server & dependency status. |
| `GET` | `/health/live` | Public | Lightweight process liveness probe (`200 OK`). |
| `GET` | `/health/ready` | Public | Dependency readiness probe checking PostgreSQL & Redis (`200 OK` / `503`). |

### 🔐 Authentication (`/auth`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/send-otp` | Public | Generates & sends 6-digit OTP. Unregistered users trigger a contact request. |
| `POST` | `/auth/verify-otp` | Public | Verifies OTP, enforces 3-device limit, registers device, and issues token pair. |
| `POST` | `/auth/refresh` | Public | Rotates refresh token atomically and issues a new access token. |
| `GET` | `/auth/protected-test`| Bearer Token | Verifies current access token and session validity. |
| `POST` | `/auth/logout` | Bearer Token | Deactivates current device and invalidates its Redis session cache. |
| `POST` | `/auth/logout-all` | Bearer Token | Deactivates all devices for the user and revokes all active Redis sessions. |
| `GET` | `/auth/devices` | Bearer Token | Retrieves all active devices registered under the user account. |
| `DELETE` | `/auth/devices/:deviceId` | Bearer Token | Logs out and deactivates a specific device session. |

### 👥 Users (`/users`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/users` | Admin | Registers a single user. Dynamically creates course if not already present. |
| `GET` | `/users?page=1&limit=20` | Admin | Fetches paginated user records with course details and total metadata. |
| `POST` | `/users/import` | Admin | Multi-part file upload (`.xlsx` or `.csv`) for bulk user creation with batch course resolution. |
| `GET` | `/users/:number` | Authenticated | Retrieves user details with associated course by registered mobile number. |

### 🎥 Videos & Streaming (`/videos`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/videos/upload-url` | Admin | Generates Cloudflare R2 Presigned PUT upload URL for direct video/thumbnail upload. |
| `POST` | `/videos` | Admin | Registers newly uploaded video metadata. Requires all 5 reference fields (`course`, `language`, `session`, `category`, `counsellingType`) to exist and be active. |
| `GET` | `/videos` | Authenticated | Paginated & filtered catalog. Course is automatically scoped by user's assigned course (UG/PG) from token. Optional filters: `session`, `category`, `language`, `counsellingType`, `isPremium`, `search`. |
| `GET` | `/videos/sections` | Authenticated | Videos grouped by `"Latest"` and each active category name for home/carousel views. Supports `limit` (default `10`, max `50`) and all catalog filters. |
| `GET` | `/videos/saved` | Authenticated | Paginated list of videos saved/bookmarked by the authenticated user (supports all catalog filters, ordered by `savedAt DESC`). |
| `GET` | `/videos/filters` | Authenticated | Retrieves all available filter options (courses, sessions, categories, languages, counsellingTypes) for frontend filter dropdowns and chips. |
| `POST` | `/videos/:id/save` | Authenticated | Saves/bookmarks a video to the authenticated user's saved list (`{ "saved": true, "videoId": "..." }`). |
| `DELETE` | `/videos/:id/save` | Authenticated | Removes a video from the authenticated user's saved list (`{ "saved": false, "videoId": "..." }`). |
| `POST` | `/videos/:id/toggle-save` | Authenticated | Toggles saved status for a video in the authenticated user's saved list. |
| `GET` | `/videos/:id` | Authenticated | Retrieves single video details with streaming URL, thumbnail URL, and `saved` status. |
| `DELETE`| `/videos/:id` | Admin | Deletes video record from database and purges files from Cloudflare R2 bucket. |

#### Sample Video Response:
```json
{
  "id": "e4f8b2d1-93c4-4a5e-b81f-723a10bc9831",
  "title": "NEET 2025 Round 1 Expected Cutoff",
  "description": "Comprehensive cutoff analysis across AIQ and State quotas",
  "isPremium": false,
  "thumbnailUrl": "https://pub-xxxx.r2.dev/thumbnails/1732612000-thumb.jpg",
  "videoUrl": "https://pub-xxxx.r2.dev/videos/1732612000-cutoff.mp4",
  "duration": 720,
  "course": "UG",
  "language": "Hindi",
  "session": "2025-26",
  "category": "Cutoff Analysis",
  "counsellingType": "All India Quota",
  "createdAt": "2026-11-26T10:00:00.000Z",
  "updatedAt": "2026-11-26T10:00:00.000Z"
}
```

#### Sample Filter Options Response (`GET /videos/filters`):
```json
{
  "courses": ["UG", "PG"],
  "sessions": ["2025-26", "2024-25"],
  "categories": [
    { "name": "Cutoff Analysis", "slug": "cutoff-analysis" },
    { "name": "College Review", "slug": "college-review" }
  ],
  "languages": ["Hindi", "English"],
  "counsellingTypes": [
    { "name": "All India Quota", "slug": "all-india-quota" },
    { "name": "State Quota", "slug": "state-quota" }
  ]
}
```

#### Sample Sectioned Response (`GET /videos/sections`):
```json
{
  "data": {
    "Latest": [
      {
        "id": "e4f8b2d1-93c4-4a5e-b81f-723a10bc9831",
        "title": "NEET 2025 Round 1 Expected Cutoff",
        "isPremium": false,
        "thumbnailUrl": "https://pub-xxxx.r2.dev/thumbnails/1732612000-thumb.jpg",
        "videoUrl": "https://pub-xxxx.r2.dev/videos/1732612000-video.mp4",
        "duration": 720,
        "durationFormatted": "00:12:00",
        "course": "UG",
        "language": "Hindi",
        "session": "2025-26",
        "category": "Cutoff Analysis",
        "counsellingType": "All India Quota",
        "createdAt": "2026-11-26T10:00:00.000Z"
      }
    ],
    "Cutoff Analysis": [
      {
        "id": "e4f8b2d1-93c4-4a5e-b81f-723a10bc9831",
        "title": "NEET 2025 Round 1 Expected Cutoff",
        "isPremium": false,
        "thumbnailUrl": "https://pub-xxxx.r2.dev/thumbnails/1732612000-thumb.jpg",
        "videoUrl": "https://pub-xxxx.r2.dev/videos/1732612000-video.mp4",
        "duration": 720,
        "durationFormatted": "00:12:00",
        "course": "UG",
        "language": "Hindi",
        "session": "2025-26",
        "category": "Cutoff Analysis",
        "counsellingType": "All India Quota",
        "createdAt": "2026-11-26T10:00:00.000Z"
      }
    ]
  }
}
```

### 🏥 Colleges, Closing Ranks & Choice Lists (`/colleges`, `/cutoffs`, `/choice-lists`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/colleges` | Admin | Create or update a college profile. |
| `POST` | `/colleges/import` | Admin | Bulk import colleges, seat quotas, fees, bonds, and closing ranks via `.csv` / `.xlsx`. |
| `POST` | `/colleges/:id/seats` | Admin | Add or update a course/quota seat entry for a college. |
| `POST` | `/colleges/seats/:seatId/cutoffs` | Admin | Upsert round/category closing rank for a college seat. |
| `GET` | `/colleges` | Authenticated | Search/filter colleges & seats (automatically course-scoped by user token). |
| `GET` | `/colleges/:id` | Authenticated | Retrieve full college profile with seat quotas and historical closing ranks. |
| `GET` | `/cutoffs` | Authenticated | Explore historical closing ranks and run rank scan (`userRank`). |
| `GET` | `/choice-lists` | Authenticated | List all saved choice lists for the authenticated user (synced across all devices). |
| `POST` | `/choice-lists` | Authenticated | Create & save a choice list (with criteria snapshot and optional initial `items`). |
| `POST` | `/choice-lists/auto-generate` | Authenticated | Auto-generate a `DREAM → REALISTIC → SAFE` choice list from rank, category, domicile, and budget. |
| `POST` | `/choice-lists/admin/assign` | Admin | Create and assign a reviewed choice list directly to a user. |
| `GET` | `/choice-lists/:id` | Authenticated | Fetch saved choice list details with ordered preferences, fees, cutoffs, and `version`. |
| `PATCH` | `/choice-lists/:id` | Authenticated | Update/sync choice list header and ordered items atomically with optimistic `version` check. |
| `PUT` | `/choice-lists/:id/save` | Authenticated | Save/sync full choice list header and ordered items atomically with optimistic `version` check. |
| `GET` | `/choice-lists/:id/filter-options` | Authenticated | Retrieve filter facet options available for the choice list's counselling scope. |
| `GET` | `/choice-lists/:id/filter-preset` | Authenticated | Fetch saved filter preset for the choice list. |
| `PUT` | `/choice-lists/:id/filter-preset` | Authenticated | Create or update the user's saved filter preset for the choice list. |
| `POST` | `/choice-lists/:id/items` | Authenticated | Append new college seats to an existing choice list. |
| `PATCH` | `/choice-lists/:id/items/:itemId` | Authenticated | Update an existing choice list item's fields/metadata. |
| `POST` | `/choice-lists/:id/items/:itemId/report-error` | Authenticated | Report a data discrepancy or issue on a specific choice list item. |
| `PATCH` | `/choice-lists/:id/reorder` | Authenticated | Update drag-and-drop `priorityOrder` transactionally. |
| `DELETE` | `/choice-lists/:id/items/:itemId` | Authenticated | Remove a choice item and re-sequence remaining priorities. |
| `POST` | `/choice-lists/:id/duplicate` | Authenticated | Clone a choice list (e.g., Round 1 → Round 2). |
| `GET` | `/choice-lists/:id/export` | Authenticated | Download ordered choice list as an `.xlsx` spreadsheet. |

### 📊 Counseling Insights & Analytics (`/insights`)

> Full request/response schemas and column definitions: [`docs/insights-api.md`](./docs/insights-api.md).

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/insights/allotments` | Authenticated | Query round-wise seat allotments (`rankRange`, `allotmentRanks[]`, `choiceNumber`, `displayCount`, `vacancies`). |
| `GET` | `/insights/closing-ranks` | Authenticated | Query historical round-wise closing ranks (`rankType`, `stateId`, `openingRank`, `closingRank`, `displayCount`). |
| `GET` | `/insights/seat-matrix` | Authenticated | Query seat matrix distributions (`displayValue`, `totalSeats`, `availableSeats`, `allottedSeats`, `vacancies`). |
| `GET` | `/insights/fees-stipend-bond` | Authenticated | Query tuition/hostel fees, 3-year stipends, bond years/penalty, `deductionDetails`, and remarks. |
| `GET` | `/insights/filters` | Authenticated | Fetch scoped report filter catalog and search facet options (`facet`, `search`, `page`, `limit`). |
| `GET` | `/insights/:report/:recordId` | Authenticated | Retrieve detailed view for a single record in `allotments`, `closing-ranks`, `seat-matrix`, or `fees-stipend-bond`. |
| `POST` | `/insights/import` | Admin | Bulk import `allotments` or `seat-matrix` rows via `.csv` / `.xlsx` (`?type=allotments\|seat-matrix`). |

### 🗂️ Catalog Lookups & Counselling Preferences (`/courses`, `/languages`, `/sessions`, `/categories`, `/counselling-types`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/courses` | Admin | List active courses (`UG`, `PG`, etc.). |
| `POST` | `/courses` | Admin | Create a new course (`{ "name": "MDS", "description": "..." }`). |
| `GET` | `/languages` | Admin | List active languages (`Hindi`, `English`, etc.). |
| `POST` | `/languages` | Admin | Create a new language (`{ "name": "Tamil" }`). |
| `GET` | `/sessions` | Admin | List active academic sessions (`2025-26`, etc.). |
| `POST` | `/sessions` | Admin | Create a new session (`{ "name": "2026-27" }`). |
| `GET` | `/categories` | Admin | List active video categories. |
| `POST` | `/categories` | Admin | Create a new video category (`{ "name": "Registration Demos" }`). |
| `GET` | `/counselling-types` | Authenticated | List active counselling types with counselling metadata (`states`, quotas, courses). |
| `POST` | `/counselling-types` | Admin | Create a new counselling type (`{ "name": "Central Quota" }`). |
| `GET` | `/counselling-types/:counsellingTypeId/preferences` | Authenticated | Fetch the authenticated user's saved preferences for a counselling type. |
| `PUT` | `/counselling-types/:counsellingTypeId/preferences` | Authenticated | Save/update user domicile, category, rank, and budget preferences for a counselling type. |
| `GET` | `/counselling-types/:counsellingTypeId/choice-options` | Authenticated | Fetch filtered eligible college/seat options for a counselling type and user criteria. |

### 🔔 Notifications & External Sync (`/notifications`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/notifications/external` | `x-api-key` Header | Webhook for external/sister apps to push notifications (`externalId` idempotency, optional `course`, `targetState`, `targetUserId`/`targetUserNumber`, `actionUrl`). |
| `POST` | `/notifications` | Admin | Create a manual or broadcast notification. |
| `GET` | `/notifications` | Authenticated | Fetch paginated notifications visible to the current user (`isRead` + `unreadCount`), isolated from other users' personal alerts. |
| `GET` | `/notifications/unread-count` | Authenticated | Get unread notification count for bell badge. |
| `GET` | `/notifications/stream` | Authenticated | Live Server-Sent Events (SSE) stream for real-time bell updates. |
| `PATCH` | `/notifications/read-all` | Authenticated | Mark all visible notifications as read for the current user. |
| `PATCH` | `/notifications/:id/read` | Authenticated | Mark a single visible notification as read. |

---

## 📥 Bulk Import Specifications

### Users (`POST /api/v1/users/import`)

When importing users via `POST /api/v1/users/import`, the uploaded file (`.csv` or `.xlsx`) must contain the following columns:

| Column | Required | Rules / Format |
| :--- | :---: | :--- |
| `number` | **Yes** | Valid phone number with optional `+` prefix (10–15 digits) |
| `name` | **Yes** | Text (max 100 characters) |
| `state` | **Yes** | Text (max 100 characters) |
| `role` | **Yes** | Must be `user` for bulk import |
| `course` | **Yes** | Any course name string (e.g. `UG`, `PG`, `MBBS`, `BDS`). Dynamically resolved & created. |
| `email` | No | Valid email format (max 150 characters) |

### Colleges & Cutoffs (`POST /api/v1/colleges/import`)

Sample ready-to-upload dataset: [`colleges-dummy-data.csv`](./colleges-dummy-data.csv) (see [`docs/colleges-and-choice-lists-api.md`](./docs/colleges-and-choice-lists-api.md) for full details).

| Column | Required | Rules / Format |
| :--- | :---: | :--- |
| `collegeName` | **Yes** | Institute full name |
| `state` | **Yes** | State name |
| `instituteType` | **Yes** | `GOVT`, `PRIVATE`, `DEEMED`, `AIIMS`, `ESIC`, or `AFMC` |
| `course` | **Yes** | Course track (e.g. `UG`, `PG`) |
| `programName` | **Yes** | Program/specialty (e.g. `MBBS`, `BDS`, `MD General Medicine`) |
| `counsellingType` | **Yes** | e.g. `All India Quota`, `State Quota`, `Deemed / Central`, `Management / NRI` |
| `quotaName` | **Yes** | e.g. `AIQ 15%`, `State 85%`, `Deemed Paid`, `NRI Quota` |
| `annualTuitionFee` | **Yes** | Non-negative integer |
| `shortName`, `city`, `establishedYear`, `bedsCount`, `universityName`, `website` | No | Additional institute metadata |
| `hostelFee`, `hostelFeeDescription`, `totalSeats`, `bondYears`, `bondPenalty`, `stipendAmount`, `stipendYear2`, `stipendYear3`, `courseType`, `degreeType`, `feeRemarks`, `stipendRemarks`, `bondRemarks`, `deductionDetails`, `remarks`, `isOpenState` | No | Seat, fee, stipend, bond, deduction (`JSON` array or `Label: Value \| ...`), and open-state metadata |
| `session`, `candidateCategory`, `rankType`, `stateId`, `openingRank`, `closingScore`, `displayCount` | No | Cutoff context (`candidateCategory`: `GEN`/`EWS`/`OBC`/`SC`/`ST`/`PWD`, `rankType`: `AIR`/`STATE`) |
| `round<1-5\|stray>OpeningRank`, `round<1-5\|stray>ClosingRank` *(or `round1`..`round5`, `stray`)*, `round<1-5\|stray>ClosingScore`, `round<1-5\|stray>DisplayCount` | No | Horizontal multi-round cutoffs on one row; legacy single-round `round` + `closingRank` is also supported |

### Insights (`POST /api/v1/insights/import`)

- **Allotments Sample:** [`insights-allotments-dummy-data.csv`](./insights-allotments-dummy-data.csv)  
  Columns: `collegeName`, `state`, `course`, `programName`, `counsellingType`, `quotaName`, `session`, `round`, `candidateCategory`, `rankType`, `stateId`, `allottedRank`, `choiceNumber`, `vacancies`, `remarks`
- **Seat Matrix Sample:** [`insights-seat-matrix-dummy-data.csv`](./insights-seat-matrix-dummy-data.csv)  
  Columns: `collegeName`, `state`, `course`, `programName`, `counsellingType`, `quotaName`, `session`, `round`, `candidateCategory`, `displayValue`, `totalSeats`, `availableSeats`, `allottedSeats`, `vacancies`, `remarks`

---

## 🧪 Testing & Code Quality

```bash
# Run unit tests with Vitest (36 test suites, 114 tests)
npm test

# Run tests in watch mode
npm run test:watch

# Generate test coverage report
npm run test:cov

# Run E2E tests
npm run test:e2e

# Run Oxlint for fast static analysis
npm run lint

# Build production bundle
npm run build

# Format code with Prettier
npm run format
```

## 📚 Documentation

- [`docs/colleges-and-choice-lists-api.md`](./docs/colleges-and-choice-lists-api.md) — Colleges, Cutoffs, Counselling Preferences, and Choice Lists API reference
- [`docs/explore-api.md`](./docs/explore-api.md) — Explore (Institutes, Courses, Universities, Counsellings) API reference
- [`docs/insights-api.md`](./docs/insights-api.md) — Counseling Insights reports, facet filters, detail endpoints, and bulk import specification
- [`docs/media-api.md`](./docs/media-api.md) — Hybrid Media upload routing (Cloudinary images + Cloudflare R2 videos/PDFs)
- [`docs/resources-api.md`](./docs/resources-api.md) — Explore Resources sessions, sets, and detail entries API reference
- [`docs/tools-api.md`](./docs/tools-api.md) — Explore Tools (Allotment Mapping, Rank Scan, Seat Increases, Merit Lists) API reference
- [`docs/choice-list-architecture.md`](./docs/choice-list-architecture.md) — Choice list persistence and cross-device sync design

---

## 🛡️ License

This project is private and proprietary. All rights reserved.
