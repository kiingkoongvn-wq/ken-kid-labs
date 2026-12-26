# Spec: Không lộ khóa bí mật và dữ liệu cá nhân

- **Mã tiền tố:** `SEC`
- **Trạng thái:** đã duyệt (giai đoạn 1); SEC-09, SEC-10 thêm ở giai đoạn 3a (nháp); SEC-11 thêm ở giai đoạn 3b (nháp); SEC-12, SEC-13 thêm ở giai đoạn 3c (nháp)
- **File liên quan:** `.gitignore`, `.env.example`, `.next/` (bản build), `lib/server/`, toàn bộ file trong repo

## Mục tiêu

Khóa bí mật Supabase, mật khẩu admin, khóa phiên, mã gia đình và dữ liệu của các bé không bao giờ nằm trong repo hay trong file gửi xuống trình duyệt.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SEC-01 | (Sửa 12/2026, GGL-18: thêm `GOOGLE_CLIENT_SECRET`, `GOOGLE_HOMES` và khóa dạng `GOCSPX-…`.) Không file nào được git theo dõi chứa khóa thật: `sb_secret_…` dài, JWT `eyJ…` dài, hay dòng `SUPABASE_SECRET_KEY=`/`ADMIN_PASSWORD=`/`SESSION_SECRET=`/`FAMILY_CODE=` có giá trị. Mẫu quét không bắt nhầm khóa giả trong test (`sb_secret_fake`). | unit |
| SEC-02 | `.gitignore` chặn `.env`, `.env.*` (trừ `.env.example`) và `.dev.vars`. | unit |
| SEC-03 | `.env.example` không có giá trị thật nào (mọi biến để trống). | unit |
| SEC-04 | (Sửa 12/2026, GGL-18: thêm ba biến `GOOGLE_*`.) Phần gửi xuống trình duyệt của bản build (`.next/static/` và các trang HTML dựng sẵn) không chứa `SUPABASE_SECRET_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `FAMILY_CODE`, `service_role`, `sb_secret_`, hay chuỗi JWT. | e2e |
| SEC-05 | Trang không gọi tới Supabase hay dịch vụ ngoài nào từ trình duyệt (chỉ gọi `/api/*` của chính Kids Lab). | e2e |
| SEC-06 | (Sửa 12/2026, GGL-18: thêm ba biến `GOOGLE_*`.) Code giao diện (`app/`, `components/`, `content/`, `lib/` trừ `lib/server/`) không nhắc tới biến môi trường bí mật (`SUPABASE_SECRET_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `FAMILY_CODE`, `service_role`). | unit |
| SEC-07 | Mọi file trong `lib/server/` có `import 'server-only'` (Next.js báo lỗi build nếu code trình duyệt import nhầm), và không file `'use client'` nào import từ `lib/server/`. | unit |
| SEC-08 | Code máy chủ (kiểm tra admin, gọi Supabase) không bị đóng gói vào `.next/static/`: không có chuỗi `kl_admin`, `pin_hash`, `/rest/v1/`. | e2e |
| SEC-09 | Không file nào trong `content/` (mọi `*.json`) chứa liên kết hay mã: `http`, `www.`, `://`, `<`, `>`. (Giai đoạn 3a, gồm `content/science.json`.) | unit |
| SEC-10 | Dữ liệu `localStorage` do Science Quiz và Daily Challenge lưu (`kl_science_<profileId>`, `kl_daily_<profileId>`) chỉ gồm số, ngày `YYYY-MM-DD` và khóa chủ đề cố định; không có tên bé, mã gia đình hay PIN; khóa chỉ chứa mã hồ sơ, không chứa tên. (Giai đoạn 3a.) | unit |
| SEC-11 | (Sửa 12/2026, MAP-09: thêm `science-elementary.json`.) (Sửa 12/2026: `content/` thêm ba file của mùa 2, xem MHA-08, MHA-19, MHA-22.) (Sửa ở giai đoạn Expert, xem EXP-01, EXP-42: `unlocked` 1–4, `stars` bốn số.) Dữ liệu `localStorage` do Logic Lab và Code Quest lưu (`kl_logic_<profileId>`, `kl_code_<profileId>`) chỉ gồm `unlocked` (số nguyên 1–3) và `stars` (ba số nguyên 0–3); không có tên bé, tên nhân vật câu đố, manh mối, mã gia đình hay PIN; khóa chỉ chứa mã hồ sơ, không chứa tên. Hai game không thêm file `*.json` nào vào `content/` (nội dung sinh từ code; sửa 12/2026: `content/` có thêm `spelling.json` của Quái Vật Tiếng Việt, xem `quai-vat.md`) và không import từ `lib/server/` trong code giao diện (SEC-07). (Giai đoạn 3b.) | unit |
| SEC-12 | `content/reading.json` (STEM Reading) tồn tại và không chuỗi nào trong đó (tiêu đề, đoạn văn, từ vựng, câu hỏi, lựa chọn, giải thích) chứa liên kết hay mã: `http`, `www.`, `://`, `<`, `>`; cùng quy tắc với SEC-09 và test quét cả file này. (Giai đoạn 3c.) | unit |
| SEC-13 | (Sửa ở giai đoạn Expert, xem EXP-24, EXP-42: `unlocked` 1–3, `stars` ba số.) Dữ liệu `localStorage` do STEM Reading lưu (`kl_reading_<profileId>`) chỉ gồm `topics` (khóa chủ đề cố định, `unlocked` số nguyên 1–2, `stars` hai số nguyên 0–3) và `read` (mảng `id` đoạn văn có thật trong `content/reading.json`, tối đa 200); không có tên bé, mã gia đình, PIN, câu trả lời hay chữ đoạn văn; khóa chỉ chứa mã hồ sơ, không chứa tên. Code giao diện của game không import từ `lib/server/` (SEC-07). (Giai đoạn 3c.) | unit |
