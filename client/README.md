# MoneyWise Frontend (`client/`)

Ứng dụng Next.js 15 App Router + Tailwind CSS cho MoneyWise (INT1334).

## 7 Routes

| Route | Render Strategy | Chức năng |
|---|---|---|
| `/` | SSG (`○`, `force-static`) | Trang giới thiệu công khai đa sắc, `ThemeToggle`, giữ root layout không đọc cookie |
| `/login` | Static (`○`) | Tab Đăng nhập / Đăng ký (RHF + Zod + thanh độ mạnh mật khẩu 4 mức) |
| `/dashboard` | SSR (`ƒ`) | Số dư, thu/chi tháng, Recharts 8 màu, cảnh báo 80/100/110%, SWR cache nền |
| `/transactions` | SSR Prefetch (`ƒ`) | Sổ giao dịch, lọc tháng/loại, optimistic CRUD + rollback, xuất Excel `.xlsx` |
| `/transactions/[id]` | Dynamic SSR (`ƒ`) | Chi tiết giao dịch độc lập, `generateMetadata`, trả `notFound()` khi sai chủ |
| `@modal/(.)transactions/[id]` | Parallel + Intercepting (`ƒ`) | Modal xem nhanh khi click giao dịch trong app, có nút mở trang SSR đầy đủ |
| `/settings` | SSR Prefetch (`ƒ`) | Server Action tháng mặc định + 3 tab Ví, Danh mục, Ngân sách (optimistic delete rollback) |
| `/admin` | Dynamic SSR (`ƒ`) | Chặn `USER` (403); `ADMIN` xem danh sách an toàn và khóa/mở `USER` optimistic |

## Thiết kế giao diện (Neo-Bauhaus Đa Sắc & Dark/Light Mode)

- **Hệ màu & Dark Mode**: `src/app/globals.css` + `tailwind.config.ts` (`darkMode: 'class'`), 5 sắc độ Cobalt / Emerald-Teal / Cerulean / Tangerine / Saffron (không thiên tím/hồng). Script chống FOUC trong `src/app/layout.tsx` đọc `localStorage('mw_theme')` / `prefers-color-scheme`; nút `src/components/ThemeToggle.tsx` chuyển đổi mượt mà.
- **Animation & UX**: `fade-up` (+ `stagger-1..6`), `scale-in` cho Modal, `float-slow` cho ambient shapes, `skeleton-shimmer` cho các file `loading.tsx`, tôn trọng `prefers-reduced-motion`, chỉ dùng Lucide SVG icons, giữ nguyên font `Inter` & `Fira_Code`.
- **Error & Loading boundaries**: `src/app/error.tsx`, `(private)/error.tsx`, và `loading.tsx` riêng tại `(private)`, `dashboard`, `transactions`, `settings`, `admin`, `@modal/(.)transactions/[id]`.

## Chiến lược State, Cache & Validation

- **Zustand Cache & Entity-scoped Revalidation** (`src/store/useAppStore.ts`): cache `summary`, `transactions` (chỉ danh sách đầy đủ `ALL` theo tháng), `wallets`, `categories`, `budgets` với TTL 30 giây, `markEntityChanged(entity)` theo phạm vi (`wallet`, `category`, `transaction`, `budget`, `all`) và xóa sạch cache khi đăng xuất hoặc đổi tài khoản.
- **Race-safe fetching**: các màn hình Dashboard, Giao dịch và Thiết lập gắn `requestSeqRef` + `AbortController` để phản hồi trễ không bao giờ ghi đè tháng/bộ lọc mới.
- **Optimistic Updates + Targeted Rollback**: xóa giao dịch (`TransactionsClient`), xóa ví/danh mục/ngân sách (`SettingsClient`, khôi phục riêng mục lỗi khi `409 Conflict`), khóa/mở tài khoản (`AdminClient`).
- **Validation đồng bộ với Server** (`src/lib/validation.ts`):
  - *Custom*: ngày lịch VN hợp lệ (`30/02` bị chặn), không quá 5 năm, tháng ngân sách `±12` tháng, hạn mức `>= 10.000 đ` bội số `1.000 đ`, kiểm tra độ mạnh mật khẩu.
  - *Cross-field*: danh mục khớp loại thu/chi, giao dịch `>= 10.000.000 đ` bắt buộc ghi chú `>= 5` ký tự, chặn trùng `(categoryId, month)`, khớp xác nhận mật khẩu.
  - *Async (debounced)*: `TransactionFormModal` dự báo % hạn mức sau giao dịch; `BudgetFormModal` kiểm tra trùng hạn mức trực tiếp từ máy chủ.
- **Server Action** (`src/app/(private)/settings/actions.ts`): `saveDefaultMonthAction` kiểm tra `YYYY-MM`, ghi cookie `mw_default_month` và gọi `revalidatePath`.

## PWA Offline

- `src/app/manifest.ts`: Web App Manifest (`MoneyWise`, `standalone`, icon 192×192 và 512×512).
- `public/sw.js`: Chỉ cache `/offline.html`, `/icons/*`, `/_next/static/*`. Bỏ qua toàn bộ `/api/*` và các trang riêng tư.
- `public/offline.html`: Công cụ tính ngân sách còn lại hoạt động tại chỗ khi mất mạng (ví dụ `100.000 - 80.000 = 20.000 đ`).

## Responsive

Kiểm tra hiển thị không tràn ngang trên 4 kích thước chuẩn:
- Mobile: `375px` (header gọn + bottom navigation + thẻ giao dịch)
- Tablet: `768px` (giữ bottom navigation + lưới thẻ 2 cột, không bắt cuộn ngang)
- Laptop gọn: `1024px` (sidebar tinh gọn + bảng/thẻ vừa khít)
- Desktop: `1440px` (sidebar rộng + 3 KPI + biểu đồ cạnh ngân sách + bảng đầy đủ)

## Chạy và build

```powershell
cd client
npm.cmd install
npm.cmd run dev      # http://localhost:3000
npm.cmd run lint
npm.cmd run build
npm.cmd start        # Bản production để kiểm thử Service Worker / PWA offline
```
