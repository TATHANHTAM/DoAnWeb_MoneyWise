# Kiểm tra phát hành

1. Trên dev, chạy npm ci, npm run lint, npm run build và npm test trong server. Ghi SHA cùng kết quả. Từ gốc chạy node scripts/routes.mjs để đối chiếu method và path. Kiểm tra schema riêng.
2. Khi được phép triển khai, đọc render.yaml, xác nhận root server, Node, cài cả devDependencies cho TypeScript ở bước build. Đặt các biến sync false trong dashboard theo server/.env.example. Chọn database moneywise riêng, giới hạn truy cập Atlas và đặt CLIENT_URL đúng origin HTTPS của frontend.
3. Bên Vercel đặt root client, API_ORIGIN và NEXT_PUBLIC_EVENTS_ORIGIN trỏ đến origin API. Build lại sau khi thay biến public.
4. Từ gốc chạy node scripts/api-smoke.mjs ORIGIN_API và node scripts/web-smoke.mjs ORIGIN_WEB với origin HTTPS không kèm đường dẫn. Ghi thời gian, SHA, HTTP status. Kiểm tra đăng nhập và hai tab trên trình duyệt riêng.
5. Nếu API lỗi, kiểm tra lệnh start, cổng và quyền kết nối DB. Nếu chỉ proxy lỗi, kiểm tra API_ORIGIN. Nếu riêng SSE lỗi, kiểm tra origin trình duyệt và CLIENT_URL. Không đưa cookie hoặc thông tin kết nối vào báo cáo.
6. Nếu lỗi sau phát hành, khôi phục phiên bản đã kiểm chứng của dịch vụ bị ảnh hưởng, kiểm tra lại health và phiên đăng nhập. Không reset dữ liệu.
