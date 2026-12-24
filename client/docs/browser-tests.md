# Chạy Playwright trên máy mới

Dùng Node 22. Chạy npm ci lần lượt trong server và client. Dừng ứng dụng đang chiếm cổng 3000 và 5000. Trong client chạy npm run test:e2e với Chrome đã cài. Nếu dùng Chromium, chạy npx playwright install chromium rồi đặt $env:PW_CHANNEL = "chromium" trong PowerShell.

playwright.config.ts tự mở API memory và build Next production. Lần đầu cần tải MongoDB binary. Nếu timeout trước khi mở trang, kiểm tra log tải binary, cổng và build trước khi sửa assertion.

|Chạy riêng trong client|Điều cần quan sát|
|---|---|
|npm run test:e2e -- theme.spec.ts|Giao diện sau reload|
|npm run test:e2e -- offline.spec.ts|Bộ tính ngoại tuyến|
|npm run test:e2e -- responsive.spec.ts|Tràn ngang và số dư lớn|
|npm run test:e2e -- stream.spec.ts|Đồng bộ tab, cô lập tài khoản|

Ghi phiên bản trình duyệt, SHA, tên test lỗi và bước đầu tiên bị lỗi. Giữ test-results trên máy. Không đưa dữ liệu phiên vào PR. Sau khi sửa chạy lại toàn bộ suite.
