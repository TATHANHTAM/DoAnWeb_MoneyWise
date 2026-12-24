# Bản đồ giao diện

|Điểm vào|Thành phần|Trách nhiệm|
|---|---|---|
|Layout riêng tư|PrivateShell, SessionRefreshGate|Điều hướng và duy trì phiên|
|Dashboard|DashboardClient, BudgetFormModal|Tổng hợp tháng và nhập hạn mức|
|Transactions|TransactionsClient, TransactionFormModal|Lọc và ghi giao dịch|
|Chi tiết|TransactionQuickViewModal, TransactionDetailClient|Xem nhanh và mở URL trực tiếp|
|Settings|SettingsClient, DefaultMonthForm|Thiết lập và lưu tháng mặc định|
|Admin|AdminClient|Quản lý người dùng|

Khi kiểm thử chi tiết, mở từ danh sách để kiểm tra modal và nút Back. Dán cùng URL vào tab mới để kiểm tra trang độc lập. Với tháng mặc định, thử cả URL có tham số tháng và lượt mở mới sau khi lưu.

Khi sửa giao dịch, đối chiếu số dư, danh sách và mức dùng ngân sách. Chỉ cập nhật dữ liệu liên quan tới tài khoản hiện tại. Kiểm tra tab thứ hai qua useEventStream và quyền tại API riêng.
