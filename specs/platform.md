# Spec: Nền tảng Next.js trên Cloudflare Workers

- **Mã tiền tố:** `PLT`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `package.json`, `next.config.ts`, `open-next.config.ts`, `wrangler.jsonc`, `worker/index.ts`,
  `.github/workflows/ci.yml`

## Mục tiêu

Kids Lab chạy bằng Next.js (App Router, TypeScript), giao diện Tailwind, deploy lên Cloudflare Workers qua
adapter OpenNext, dữ liệu ở một project Supabase Postgres riêng (không chung với blog). Code chưa qua test thì không lên môi trường thật.

## Ngoài phạm vi

- Không dùng Vercel hay máy chủ riêng. Không dùng Next.js middleware/proxy; giới hạn số lần đăng nhập nằm ở worker bọc ngoài (PRF-14).

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| PLT-01 | Lệnh `npm run build` và `npm run cf:build` luôn chạy unit test (Vitest) trước khi build; test đỏ thì build dừng. | unit |
| PLT-02 | `wrangler.jsonc` trỏ `main` tới `worker/index.ts`, bật `nodejs_compat`, phục vụ file tĩnh từ `.open-next/assets`, và không chứa khóa bí mật hay biến `vars` nhạy cảm. | unit |
| PLT-03 | Sau `npm run cf:build`, thư mục file tĩnh `.open-next/assets` không chứa file `.html`, nên mọi request đều đi qua worker (để header bảo mật và giới hạn số lần luôn áp dụng). | unit (sau cf:build) |
| PLT-04 | Bản worker đã đóng gói (gzip) nhỏ hơn 3 MiB, giới hạn của gói Cloudflare Workers Free. | unit (sau cf:build) |
| PLT-05 | (Sửa 12/2026, xem PFL-08: Playwright tách thành nhiều phần chạy song song ở job riêng.) CI trên GitHub chạy unit test, build Next.js, build cho Cloudflare và kiểm PLT-03/04, và Playwright trên bản build Next.js, trên mỗi pull request. | unit (đọc `ci.yml`) |

## Bảo mật và dữ liệu cá nhân

Khóa bí mật (`SUPABASE_SECRET_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `FAMILY_CODE`) chỉ đặt trong Cloudflare > Worker > Settings > Variables and Secrets
(loại Secret), không nằm trong `wrangler.jsonc`, không có tiền tố `NEXT_PUBLIC_`. Xem `data-protection.md`.

## Câu hỏi còn mở

- Tên miền riêng cho Kids Lab: chị chọn khi tạo Worker trên Cloudflare.
