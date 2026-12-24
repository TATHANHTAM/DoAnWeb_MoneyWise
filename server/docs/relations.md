# Quan hệ dữ liệu MoneyWise

```mermaid
erDiagram
  User ||--o{ Wallet : owns
  User ||--o{ Category : defines
  User ||--o{ Transaction : records
  User ||--o{ Budget : sets
  Wallet ||--o{ Transaction : funds
  Category ||--o{ Transaction : classifies
  Category ||--o{ Budget : limits
```

Đây là quan hệ nghiệp vụ giữa các model trong src/models. Khi ghi giao dịch, ví và danh mục phải thuộc người đang đăng nhập. Loại danh mục phải khớp loại giao dịch. Khi xoá ví hoặc danh mục đang được tham chiếu, kiểm tra phản hồi 409.

Ngân sách giới hạn chi theo chủ sở hữu, tháng và danh mục chi. Không gắn trực tiếp ngân sách với ví. Ví dụ hai ví cùng chi 30.000 và 50.000 cho ăn uống trong tháng thì ngân sách ăn uống 100.000 đã dùng 80%. Khi đổi danh mục khoản 30.000, kiểm tra cả hai nhóm và giữ nguyên tổng chi.
