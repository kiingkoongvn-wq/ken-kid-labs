# Spec: Sảnh và trang bố mẹ

- **Mã tiền tố:** `HUB`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `app/page.tsx`, `components/Home.tsx`, `app/parents/page.tsx`

## Mục tiêu

Bé thấy ngay hôm nay cần ôn gì và vào game; phụ huynh đọc được hệ thống ghi gì và xóa thế nào.

## Ngoài phạm vi

- Memory Match, Science Quiz, Daily Challenge, huy hiệu (giai đoạn 2, 3): chỉ hiện thẻ "Coming soon".

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HUB-01 | Khi đã đăng nhập, sảnh chào bé bằng tên, hiện số dạng đến hạn ôn, thẻ Math Dojo dẫn tới `/math`; Memory Match và Science Quiz hiện "Coming soon" và không bấm được. | e2e |
| HUB-02 | Trang `/parents` (tiếng Việt) nói rõ ghi những gì, không ghi IP, giữ bao lâu, cách xóa; trang `/` và `/math` không có liên kết ra trang ngoài. | e2e |
| HUB-03 | Nút "Đổi bé" trên sảnh gọi `POST /api/session/logout` và quay về màn chọn hồ sơ. | e2e |

## Bảo mật và dữ liệu cá nhân

Sảnh lấy tên bé qua `/api/me` sau khi đăng nhập; trang tĩnh không chứa tên.
