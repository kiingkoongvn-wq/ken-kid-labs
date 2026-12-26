# Spec: Header bảo mật cho trang công khai

- **Mã tiền tố:** `HDR`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `lib/security-headers.ts`, `next.config.ts` (`headers()`)

## Mục tiêu

Trang công khai được trình duyệt bảo vệ thêm: không bị nhúng vào iframe trang khác (clickjacking),
không đoán sai kiểu file, không gửi đường dẫn đầy đủ sang trang khác, không xin quyền camera/micro/vị trí.

## Ngoài phạm vi

- CSP chặt cho script (`script-src`): Next.js chèn script nội tuyến; cần nonce, làm sau.
- Header của `/admin` và `/api/*`: route handler tự đặt (xem `profiles.md`), `headers()` không áp cho hai đường này.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HDR-01 | (Sửa 12/2026, GGL-22: `/bo-me` tự đặt header chặt như `/admin`.) Mọi trang công khai (mọi đường trừ `/admin` và `/api`, cấu hình trong `headers()` của `next.config.ts`) có các header: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` tắt `camera`, `microphone`, `geolocation`. | unit |
| HDR-02 | `Content-Security-Policy` của trang công khai có `frame-ancestors 'none'`, `base-uri 'self'`, `object-src 'none'`, `form-action 'self'`, và không có `unsafe-eval`. | unit |
| HDR-03 | `Strict-Transport-Security` có `max-age` ít nhất 1 năm (31536000). | unit |
| HDR-05 | Sau khi deploy, `curl -sI https://<trang>/` trả về đủ header ở HDR-01 tới HDR-03 (kiểm lại trên môi trường thật sau lần deploy đầu). | thủ công |
| HDR-06 | Khi mở `/`, `/math` và `/parents` trên bản build (`next start`) thì phản hồi thật có đủ header ở HDR-01 tới HDR-03; `/admin` giữ CSP riêng chặt hơn (`default-src 'none'`); phản hồi `/api/*` có `Cache-Control: no-store`. | e2e |

Ghi chú: mã số 4 của nhóm này đã bỏ (tiêu chí riêng của blog), nên bảng nhảy từ 3 sang 5.

## Bảo mật và dữ liệu cá nhân

Không đọc hay ghi dữ liệu. `Referrer-Policy` giảm lượng URL đầy đủ gửi sang trang ngoài.

## Câu hỏi còn mở

- Siết CSP (`script-src` với nonce) cho Next.js.
