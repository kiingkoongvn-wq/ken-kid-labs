# Spec: Hồ sơ từng bé, mã gia đình, PIN và trang admin

- **Mã tiền tố:** `PRF`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `lib/server/session.ts`, `lib/server/pin.ts`, `lib/server/profiles.ts`, `lib/server/admin.ts`,
  `app/api/session/*`, `app/api/profiles`, `app/api/me`, `app/admin/route.ts`, `worker/rate-limit.ts`

## Mục tiêu

Kids Lab chỉ dành cho các bé trong gia đình. Phụ huynh tạo hồ sơ cho từng bé (biệt danh, lớp, màu, PIN) ở `/admin`.
Bé nhập mã gia đình một lần trên mỗi máy, chọn hồ sơ của mình, nhập PIN rồi chơi; kết quả ghi theo hồ sơ.

## Ngoài phạm vi

- Không đăng ký tài khoản, không email, không mạng xã hội, không quên mật khẩu qua email.
- Không lưu ngày sinh, ảnh, trường học hay họ tên đầy đủ.
- Trang phân tích kết quả cho phụ huynh: giai đoạn 2.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| PRF-01 | Khi gửi `POST /api/session/family` với mã gia đình đúng (`FAMILY_CODE`, so sánh thời gian cố định) thì trả 200, đặt cookie `kl_family` (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, hạn 30 ngày) và trả danh sách hồ sơ; sai mã thì trả 401 thông báo chung, không đặt cookie. | unit |
| PRF-02 | Khi gọi `GET /api/profiles` không có cookie `kl_family` hợp lệ thì trả 401 và không gọi Supabase; có cookie thì trả hồ sơ chỉ gồm `id`, `name`, `grade`, `color` (không có PIN, salt, số lần sai). | unit |
| PRF-03 | Khi gửi `POST /api/session/login` có cookie gia đình, `profileId` dạng UUID và PIN đúng thì trả 200, đặt cookie `kl_kid` ký HMAC (`HttpOnly`, `Secure`, `SameSite=Strict`, hạn 30 ngày) và đặt lại số lần sai về 0. | unit |
| PRF-04 | Khi nhập sai PIN thì trả 401 thông báo chung và tăng số lần sai; lần sai thứ 5 khóa hồ sơ 15 phút; trong lúc khóa thì trả 423 kể cả khi PIN đúng. | unit |
| PRF-05 | Khi cookie `kl_kid` hoặc `kl_family` bị sửa (đổi mã hồ sơ, đổi chữ ký) hoặc đã hết hạn thì API coi như chưa đăng nhập (401). | unit |
| PRF-06 | Chữ ký phiên dùng `SESSION_SECRET`: đổi khóa thì mọi phiên cũ hết hiệu lực. Thiếu `SESSION_SECRET` (dưới 32 ký tự) hoặc `FAMILY_CODE` (dưới 8 ký tự) thì API đăng nhập trả 503 (không cho vào). | unit |
| PRF-07 | Khi gửi `POST /api/session/logout` thì cookie `kl_kid` bị xóa (`Max-Age=0`), cookie gia đình giữ nguyên để bé khác đăng nhập. | unit |
| PRF-08 | Mọi API `POST` từ chối request khác trang (`Origin` khác hoặc `Sec-Fetch-Site: cross-site`) bằng 403; body không phải JSON hợp lệ hoặc sai định dạng thì trả 400, không bao giờ 500. | unit |
| PRF-09 | PIN được băm bằng PBKDF2-SHA-256 với 100000 vòng và salt ngẫu nhiên 16 byte; hai lần băm cùng PIN cho kết quả khác nhau; chuỗi lưu không chứa PIN; kiểm PIN so sánh thời gian cố định. | unit |
| PRF-10 | Khi gọi `GET /api/me` có phiên bé thì trả `id`, `name`, `grade`, `color` của đúng hồ sơ trong cookie; không có phiên thì 401. | unit |
| PRF-11 | Trang `/admin` cần đăng nhập bằng `ADMIN_PASSWORD` (ít nhất 12 ký tự, thiếu thì 503); phiên admin là cookie ký HMAC `Path=/admin`; mọi phản hồi có `noindex`, `Cache-Control: no-store`, CSP `default-src 'none'`. Sai mật khẩu thì 401. | unit |
| PRF-12 | Khi admin tạo hồ sơ với tên 1–20 ký tự (bỏ khoảng trắng hai đầu, không ký tự điều khiển), lớp 7–9, màu trong danh sách cho sẵn, PIN 4–6 chữ số thì Supabase nhận một dòng có PIN đã băm; dữ liệu sai thì trả 400 và không ghi gì. Tên được escape khi hiện trong trang admin. | unit |
| PRF-13 | Admin đổi PIN (đồng thời mở khóa) và xóa hồ sơ được; xóa hồ sơ xóa luôn kết quả học (khóa ngoại `on delete cascade`). Mọi form admin kiểm CSRF như PRF-08. | unit |
| PRF-14 | `POST /api/session/family`, `POST /api/session/login` và `POST /admin` bị giới hạn số lần theo IP bằng binding `LOGIN_LIMITER`; vượt giới hạn thì 429. IP chỉ dùng làm khóa đếm, không lưu. | unit |
| PRF-15 | Khi mở `/` chưa đăng nhập thì thấy ô nhập mã gia đình; nhập đúng thì thấy các hồ sơ; chọn hồ sơ, nhập PIN thì vào sảnh có tên bé. | e2e |

## Bảo mật và dữ liệu cá nhân

- Supabase chỉ được gọi từ máy chủ bằng `SUPABASE_SECRET_KEY`; bảng bật RLS, không có quyền cho `anon`.
- `SESSION_SECRET`, `FAMILY_CODE`, `ADMIN_PASSWORD` là Secret trên Cloudflare, không nằm trong repo hay `wrangler.jsonc`.
- Trang tĩnh không chứa tên các bé; tên chỉ trả qua API sau khi nhập mã gia đình.

## Câu hỏi còn mở

- Có cần khóa cả trang tĩnh bằng middleware không: hiện trang tĩnh không chứa dữ liệu nào của bé, nên chưa cần.
