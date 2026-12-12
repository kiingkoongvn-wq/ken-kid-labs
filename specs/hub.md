# Spec: Sảnh và trang bố mẹ

- **Mã tiền tố:** `HUB`
- **Trạng thái:** đã duyệt (giai đoạn 1); HUB-01 sửa và HUB-04, HUB-05 thêm ở giai đoạn 2 (nháp)
- **File liên quan:** `app/page.tsx`, `components/Home.tsx`, `app/parents/page.tsx`

## Mục tiêu

Bé thấy ngay hôm nay cần ôn gì và vào game; phụ huynh đọc được hệ thống ghi gì và xóa thế nào.

## Ngoài phạm vi

- Science Quiz, Daily Challenge, huy hiệu (giai đoạn 3): chỉ hiện thẻ "Coming soon".
- Hiện tầng hay kết quả Memory Match trên sảnh hoặc trang bố mẹ.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HUB-01 | Khi đã đăng nhập, sảnh chào bé bằng tên, hiện số dạng đến hạn ôn, thẻ Math Dojo dẫn tới `/math`; Science Quiz và Daily Challenge hiện "Coming soon" và không bấm được. (Sửa ở giai đoạn 2: Memory Match không còn là "Coming soon", xem HUB-04.) | e2e |
| HUB-02 | Trang `/parents` (tiếng Việt) nói rõ ghi những gì, không ghi IP, giữ bao lâu, cách xóa; trang `/` và `/math` không có liên kết ra trang ngoài. | e2e |
| HUB-03 | Nút "Đổi bé" trên sảnh gọi `POST /api/session/logout` và quay về màn chọn hồ sơ. | e2e |
| HUB-04 | Khi đã đăng nhập, thẻ Memory Match trên sảnh là liên kết `<a href="/memory">` bấm được (cả bằng bàn phím), không có chữ "Coming soon"; bấm vào thì tới `/memory`. | e2e |
| HUB-05 | Trang `/parents` nói rõ Memory Match ghi gì (chủ đề, tầng, số lượt, số sao, thời gian; không ghi chữ bé nhập) và tầng Memory Match chỉ lưu trên máy. | e2e |

## Bảo mật và dữ liệu cá nhân

Sảnh lấy tên bé qua `/api/me` sau khi đăng nhập; trang tĩnh không chứa tên. Thẻ Memory Match là liên kết nội bộ,
không đọc thêm dữ liệu nào.

## Câu hỏi còn mở

- Đã quyết: thêm thẻ Daily Challenge "Coming soon" trên sảnh; sảnh có đúng hai chữ "Coming soon" (Science Quiz, Daily Challenge).
