# MoneyWise — Website Quản Lý Thu Chi Cá Nhân (INT1334)

Ứng dụng web fullstack quản lý thu chi cá nhân bằng VND cho đồ án cuối kỳ môn **Lập trình Web (INT1334)**,

## Kiến trúc hệ thống

```text
Trình duyệt ──► Next.js 15 (App Router, Vercel) ──► Express + Mongoose (Render) ──► MongoDB Atlas (db: moneywise)
                 SSG / SSR / Server Action           Auth, CRUD, Summary, Excel
Trình duyệt ◄── Luồng SSE trực tiếp từ Express (Authorization: Bearer <sse-token>)
```

- **Monorepo hai package TypeScript độc lập**:
  - `server/`: Express 4, Mongoose 8, Zod, bcryptjs, jsonwebtoken, ExcelJS, Vitest + Supertest + `mongodb-memory-server`.
  - `client/`: Next.js 15 App Router, React 19, Tailwind CSS, Zustand, React Hook Form + Zod, Recharts, Lucide Icons, PWA Service Worker.
- MoneyWise sử dụng cơ sở dữ liệu riêng `moneywise`.
- **Bảo mật phiên**: Cookie `HttpOnly`, `SameSite=Lax`, `Secure` (production), `Path=/`. Access JWT ngắn hạn (15 phút) + SSE JWT (5 phút) đều gắn claim `tv` (`tokenVersion`). Refresh token ngẫu nhiên lưu bản băm SHA-256 trên `User`, xoay vòng nguyên tử (`findOneAndUpdate`). Đăng xuất hoặc bị ADMIN khóa đều tăng `tokenVersion`, thu hồi refresh token và ngắt ngay SSE (mở khóa không hồi sinh phiên cũ). Kiểm tra `Origin` cho request ghi và đặt `Cache-Control: no-store` cho dữ liệu riêng tư.

## Thiết kế giao diện (Neo-Bauhaus Đa Sắc & Dark/Light Mode)

- **Bảng màu mỹ thuật đa sắc** (`client/src/app/globals.css`, `client/tailwind.config.ts`): lấy cảm hứng từ Neo-Bauhaus / Risograph với 5 sắc độ chủ đạo — **Ultramarine Cobalt** (`#1d4ed8`), **Jade Emerald/Teal** (`#047857` / `#0d9488`), **Cerulean Sky** (`#0284c7`), **Vermilion Tangerine** (`#c2410c`), **Saffron Gold** (`#b45309`) — không thiên tím/hồng.
- **Dark / Light Mode chống FOUC**: `darkMode: 'class'` kết hợp script khởi tạo sớm trong `layout.tsx` (`mw_theme`), tự đồng bộ `prefers-color-scheme`, nút chuyển `ThemeToggle` ở header/sidebar, và `@media (prefers-color-scheme: dark)` trên `public/offline.html`.
- **Animation & Accessibility**: keyframes `fade-up`, `scale-in`, `float-slow`, `shimmer` (có `stagger-1..6`), tương phản WCAG AA (`>= 4.5:1`), tôn trọng `prefers-reduced-motion`, vùng bấm `>= 44px`, chỉ dùng icon SVG (Lucide).

## Kiến trúc Frontend nâng cao (Next.js 15 App Router)

- **Chiến lược render tối ưu theo route**: `/` dùng `force-static` (`○` SSG), `/login` & `/manifest.webmanifest` tĩnh (`○`); `/dashboard`, `/transactions`, `/settings`, `/transactions/[id]`, `/admin` dùng Dynamic SSR (`ƒ`) có **SSR prefetch** song song để tránh chớp loading lần đầu.
- **Parallel & Intercepting Routes**: slot `(private)/@modal/(.)transactions/[id]` mở modal xem nhanh khi click giao dịch trong app (giữ URL `/transactions/[id]`), có `default.tsx`, `[...catchAll]/page.tsx`, `loading.tsx`, `error.tsx`; tải trực tiếp hoặc nhấn *"Mở trang đầy đủ"* sẽ render trang SSR đầy đủ.
- **Error & Loading boundaries**: `src/app/error.tsx`, `(private)/error.tsx`, cùng skeleton shimmer `loading.tsx` riêng cho `(private)`, `dashboard`, `transactions`, `settings`, `admin`.
- **State & đồng bộ đa tab**: `useAppStore.ts` lưu cache theo tháng (TTL 30 giây), quản lý `entityVersions` theo từng loại dữ liệu (`wallet`, `category`, `transaction`, `budget`, `all`), chỉ tải lại dữ liệu màn hình đang xem khi nhận sự kiện SSE. Hủy request cũ bằng `AbortController` + số thứ tự để chặn phản hồi trễ ghi đè dữ liệu mới. Xóa giao dịch/ví/danh mục/ngân sách rollback mục bị lỗi mà không đè thay đổi mới.
- **Validation đồng bộ Client & Server** (`client/src/lib/validation.ts` + Express Zod controllers):
  - *Custom rules*: ngày lịch thực (chặn `30/02`), không ở tương lai, giới hạn lùi 5 năm, tháng ngân sách `±12` tháng, hạn mức tối thiểu `10.000 đ` bội số `1.000 đ`, thang độ mạnh mật khẩu 4 mức.
  - *Cross-field (cả POST và trạng thái gộp PATCH)*: khớp loại giao dịch–danh mục, giao dịch `>= 10.000.000 đ` bắt buộc ghi chú `>= 5` ký tự, chặn trùng `(categoryId, month)`, khớp xác nhận mật khẩu.
  - *Async (debounced, race-safe)*: dự báo % ngân sách sau giao dịch trên `TransactionFormModal` và kiểm tra trùng hạn mức trực tiếp trên máy chủ ở `BudgetFormModal`.
  - `server/src/services/integrity.ts` kết hợp khóa theo ID trong tiến trình API với MongoDB transaction trên replica set. Cả `dev:memory` và Vitest đều dùng `MongoMemoryReplSet`.

## Sơ đồ thực thể (ERD)

```mermaid
erDiagram
    User ||--o{ Wallet : owns
    User ||--o{ Category : owns
    User ||--o{ Transaction : owns
    User ||--o{ Budget : owns
    Wallet ||--o{ Transaction : holds
    Category ||--o{ Transaction : classifies
    Category ||--o{ Budget : limits

    User {
        ObjectId _id
        string name
        string email UK
        string passwordHash
        string role "USER | ADMIN"
        boolean isActive
        string refreshHash
        date refreshExpiresAt
    }
    Wallet {
        ObjectId _id
        ObjectId userId FK
        string name
        int initialBalance
    }
    Category {
        ObjectId _id
        ObjectId userId FK
        string name
        string type "INCOME | EXPENSE"
    }
    Transaction {
        ObjectId _id
        ObjectId userId FK
        ObjectId walletId FK
        ObjectId categoryId FK
        string type "INCOME | EXPENSE"
        int amount
        string date "YYYY-MM-DD"
        string note
    }
    Budget {
        ObjectId _id
        ObjectId userId FK
        ObjectId categoryId FK
        string month "YYYY-MM"
        int limit
    }
```

Index ràng buộc:
- `users`: unique `{ email: 1 }`
- `wallets`: unique `{ userId: 1, name: 1 }`
- `categories`: unique `{ userId: 1, type: 1, name: 1 }`
- `transactions`: `{ userId: 1, date: -1 }`
- `budgets`: unique `{ userId: 1, categoryId: 1, month: 1 }`

## Danh sách API (`/api`)

Phản hồi thành công: `{ "data": ... }`. Lỗi: `{ "error": { "code": "...", "message": "..." } }`.

| Endpoint | Phương thức | Mô tả |
|---|---|---|
| `/api/health` | `GET` | Kiểm tra kết nối DB (`200` / `503`), không lộ host |
| `/api/auth/register` | `POST` | Đăng ký (luôn gán role `USER`) |
| `/api/auth/login` | `POST` | Đăng nhập, cấp HttpOnly cookie |
| `/api/auth/refresh` | `POST` | Xoay vòng refresh token, cấp cặp phiên mới |
| `/api/auth/logout` | `POST` | Thu hồi refresh hash, đóng luồng SSE, xóa cookie |
| `/api/auth/me` | `GET` | Thông tin người dùng hiện tại |
| `/api/wallets` | `GET, POST` | Danh sách / tạo ví (lọc theo `userId`) |
| `/api/wallets/:id` | `GET, PATCH, DELETE` | Xem / sửa / xóa ví (`409` nếu còn giao dịch) |
| `/api/categories` | `GET, POST` | Danh sách / tạo danh mục |
| `/api/categories/:id` | `GET, PATCH, DELETE` | Xem / sửa / xóa (`409` nếu đang dùng hoặc đổi loại) |
| `/api/transactions` | `GET, POST` | Lọc theo `month`, `type`, `walletId`, `categoryId`; kiểm tra chéo loại & ngày VN |
| `/api/transactions/:id` | `GET, PATCH, DELETE` | Xem / sửa / xóa giao dịch (`404` nếu không thuộc chủ) |
| `/api/budgets` | `GET, POST` | Hạn mức theo tháng (chỉ danh mục `EXPENSE`, unique index) |
| `/api/budgets/:id` | `GET, PATCH, DELETE` | Xem / sửa / xóa hạn mức (`409` khi trùng) |
| `/api/summary?month=YYYY-MM` | `GET` | Số dư toàn kỳ, thu/chi tháng, `byCategory`, `budgetProgress`, `alerts` (80/100/110%) |
| `/api/reports/excel?month=YYYY-MM` | `GET` | Xuất file `.xlsx` (ExcelJS) theo đúng chủ dữ liệu & tháng |
| `/api/events/token` | `POST` | Cấp JWT ngắn hạn (5 phút, `purpose: 'sse'`) |
| `/api/events` | `GET` | Luồng SSE (`Authorization: Bearer <token>`, từ chối token qua URL) |
| `/api/admin/users` | `GET` | Chỉ `ADMIN`; chỉ trả trường an toàn, không trả hash/token |
| `/api/admin/users/:id` | `PATCH` | Chỉ `ADMIN`; khóa/mở `USER`, khóa sẽ thu hồi phiên & ngắt SSE |

## Chạy local trên 2 terminal

Yêu cầu: **Node.js 20+** (trên Windows PowerShell nếu script `npm.ps1` bị chặn, dùng `npm.cmd`).

### Cách 1 — Chạy ngay với database thử nghiệm in-memory (`moneywise`)

Không cần cài MongoDB hay có tài khoản Atlas:

```powershell
# Terminal 1 — Backend (cổng 5000, tự seed dữ liệu mẫu vào DB moneywise in-memory)
cd server
npm.cmd install
npm.cmd run dev:memory
```

```powershell
# Terminal 2 — Frontend (cổng 3000)
cd client
npm.cmd install
npm.cmd run dev
```

Hoặc để kiểm thử PWA offline trên bản production:
```powershell
cd client
npm.cmd run build
npm.cmd start
```

> Tài khoản seeded trong chế độ `dev:memory`:
> - `admin@moneywise.local` (`ADMIN`)
> - `demo@moneywise.local` (`USER` — số dư mẫu `1.420.000 đ`, cảnh báo `80%`)
> - `other@moneywise.local` (`USER` — kiểm tra cô lập dữ liệu hai tài khoản)
>
> Mật khẩu mặc định chỉ dùng cho môi trường test local trong `server/src/dev-memory.ts`; với Atlas/production hãy đặt qua biến môi trường riêng.

### Cách 2 — Chạy với MongoDB Atlas (`moneywise`)

1. Sao chép `server/.env.example` thành `server/.env`, điền đầy đủ giá trị (không commit `.env`).
2. Sao chép `client/.env.example` thành `client/.env.local`, điền:
   - `API_ORIGIN=http://localhost:5000`
   - `NEXT_PUBLIC_EVENTS_ORIGIN=http://localhost:5000`
3. Seed dữ liệu idempotent (từ chối nếu DB khác `moneywise`):
   ```powershell
   cd server
   npm.cmd run seed
   ```
4. Chạy `npm.cmd run dev` ở hai terminal.

## Kiểm thử, Lint & Build

```powershell
# Server (9 unit + 8 integration = 17 tests trên MongoMemoryReplSet DB moneywise)
cd server
npm.cmd run lint
npm.cmd run build
npm.cmd test

# Client
cd client
npm.cmd run lint
npm.cmd run build
```

Các bài kiểm thử trong `server/tests/` bao gồm tính toán thu chi, phân quyền, xuất Excel và xử lý thao tác ghi đồng thời.

## Biến môi trường (xem `.env.example`)

### `server/.env.example`
- `PORT` — cổng backend (local `5000`; Render tự cấp).
- `MONGODB_URI` — chuỗi kết nối Atlas trỏ riêng tới database `moneywise`.
- `CLIENT_URL` — origin frontend (ví dụ `http://localhost:3000` hoặc URL Vercel HTTPS).
- `JWT_ACCESS_SECRET` — chuỗi bí mật ký Access JWT & SSE token.
- `JWT_REFRESH_SECRET` — chuỗi bí mật dự phòng cho cấu hình refresh.
- `SEED_ADMIN_PASSWORD` — mật khẩu admin khi chạy script seed (không đưa lên host nếu không seed).
- `SEED_USER_PASSWORD` — mật khẩu user mẫu khi chạy script seed.

### `client/.env.example`
- `API_ORIGIN` — origin backend dùng cho Next.js rewrite `/api/*` và SSR.
- `NEXT_PUBLIC_EVENTS_ORIGIN` — origin backend công khai để trình duyệt mở SSE trực tiếp (không đặt bí mật trong `NEXT_PUBLIC_*`).


---

Chi tiết frontend xem thêm tại [client/README.md](./client/README.md).


## Kiểm tra từ bản clone mới trên Windows

Dùng hai cửa sổ PowerShell tại thư mục gốc repo, Node.js 20+ và Google Chrome.
Giữ cổng 5000 và 3000 trống trước khi chạy. Không cần Atlas hoặc .env để thử local.
Lần đầu mongodb-memory-server có thể tải MongoDB binary.

**Cửa sổ 1 · API với dữ liệu tạm**

```powershell
Set-Location server
npm.cmd ci
npm.cmd run lint
npm.cmd run build
npm.cmd test
npm.cmd run dev:memory
```

**Cửa sổ 2 · Frontend production**

```powershell
Set-Location client
npm.cmd ci
npm.cmd run lint
npm.cmd run build
npm.cmd start
```

Dừng tại bước có mã thoát khác 0. Sau khi cả hai dịch vụ sẵn sàng, mở
[health trực tiếp](http://localhost:5000/api/health) và
[health qua proxy](http://localhost:3000/api/health). Cả hai phải trả HTTP 200,
status ok và db connected. Tạo tài khoản thử tại /login và kiểm tra Dashboard.
Dữ liệu in-memory chỉ dùng tạm thời. Dừng từng tiến trình bằng Ctrl+C.
Khi chạy E2E tự khởi động dịch vụ, không khởi động hai terminal này cùng lúc.

