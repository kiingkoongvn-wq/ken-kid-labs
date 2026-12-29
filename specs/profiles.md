# Spec: Hồ sơ từng bé, mã gia đình, PIN và trang admin

- **Mã tiền tố:** `PRF`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `lib/server/session.ts`, `lib/server/pin.ts`, `lib/server/profiles.ts`, `lib/server/admin.ts`,
  `app/api/session/*`, `app/api/profiles`, `app/api/me`, `app/admin/route.ts`, `worker/rate-limit.ts`

## Mục tiêu

Kids Lab chỉ dành cho các bé trong gia đình. Phụ huynh tạo hồ sơ cho từng bé (biệt danh, lớp, màu, PIN) ở `/admin`.
Bé nhập mã gia đình một lần trên mỗi máy, chọn hồ sơ của mình, nhập PIN rồi chơi; kết quả ghi theo hồ sơ.

## Ngoài phạm vi

- (Sửa 12/2026: bố mẹ có thể đăng nhập bằng Gmail, xem `dang-nhap-google.md`; vẫn không lưu email.) Không đăng ký tài khoản, không email, không mạng xã hội, không quên mật khẩu qua email.
- Không lưu ngày sinh, ảnh, trường học hay họ tên đầy đủ.
- Trang phân tích kết quả cho phụ huynh: giai đoạn 2.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| PRF-01 | Khi gửi `POST /api/session/family` với mã gia đình đúng (`FAMILY_CODE`, so sánh thời gian cố định) thì trả 200, đặt cookie `kl_family` (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, hạn 30 ngày) và trả danh sách hồ sơ; sai mã thì trả 401 thông báo chung, không đặt cookie. | unit |
| PRF-02 | (Sửa 12/2026, GGL-08, GGL-09: chỉ trả hồ sơ của nhà đang đăng nhập; mã gia đình là nhà 1. `kl_home` của Google thay được `kl_family`.) Khi gọi `GET /api/profiles` không có cookie `kl_family` hợp lệ thì trả 401 và không gọi Supabase; có cookie thì trả hồ sơ chỉ gồm `id`, `name`, `grade`, `color` (không có PIN, salt, số lần sai). | unit |
| PRF-03 | Khi gửi `POST /api/session/login` có cookie gia đình, `profileId` dạng UUID và PIN đúng thì trả 200, đặt cookie `kl_kid` ký HMAC (`HttpOnly`, `Secure`, `SameSite=Strict`, hạn 30 ngày) và đặt lại số lần sai về 0. | unit |
| PRF-04 | Khi nhập sai PIN thì trả 401 thông báo chung và tăng số lần sai; lần sai thứ 5 khóa hồ sơ 15 phút; trong lúc khóa thì trả 423 kể cả khi PIN đúng. | unit |
| PRF-05 | Khi cookie `kl_kid` hoặc `kl_family` bị sửa (đổi mã hồ sơ, đổi chữ ký) hoặc đã hết hạn thì API coi như chưa đăng nhập (401). | unit |
| PRF-06 | Chữ ký phiên dùng `SESSION_SECRET`: đổi khóa thì mọi phiên cũ hết hiệu lực. Thiếu `SESSION_SECRET` (dưới 32 ký tự) hoặc `FAMILY_CODE` (dưới 8 ký tự) thì API đăng nhập trả 503 (không cho vào). | unit |
| PRF-07 | Khi gửi `POST /api/session/logout` thì cookie `kl_kid` bị xóa (`Max-Age=0`), cookie gia đình giữ nguyên để bé khác đăng nhập. | unit |
| PRF-08 | Mọi API `POST` từ chối request khác trang (`Origin` khác hoặc `Sec-Fetch-Site: cross-site`) bằng 403; body không phải JSON hợp lệ hoặc sai định dạng thì trả 400, không bao giờ 500. | unit |
| PRF-09 | PIN được băm bằng PBKDF2-SHA-256 với 100000 vòng và salt ngẫu nhiên 16 byte; hai lần băm cùng PIN cho kết quả khác nhau; chuỗi lưu không chứa PIN; kiểm PIN so sánh thời gian cố định. | unit |
| PRF-10 | (Sửa 12/2026, LVL-04: thêm `levels` khi đã đặt.) Khi gọi `GET /api/me` có phiên bé thì trả `id`, `name`, `grade`, `color` của đúng hồ sơ trong cookie; không có phiên thì 401. | unit |
| PRF-11 | Trang `/admin` cần đăng nhập bằng `ADMIN_PASSWORD` (ít nhất 12 ký tự, thiếu thì 503); phiên admin là cookie ký HMAC `Path=/admin`; mọi phản hồi có `noindex`, `Cache-Control: no-store`, CSP `default-src 'none'`. Sai mật khẩu thì 401. | unit |
| PRF-12 | (Sửa 12/2026, LVL-02: lớp 1–9, thêm level từng trò.) Khi admin tạo hồ sơ với tên 1–20 ký tự (bỏ khoảng trắng hai đầu, không ký tự điều khiển), lớp 1–9, màu trong danh sách cho sẵn, PIN 4–6 chữ số thì Supabase nhận một dòng có PIN đã băm; dữ liệu sai thì trả 400 và không ghi gì. Tên được escape khi hiện trong trang admin. | unit |
| PRF-13 | Admin đổi PIN (đồng thời mở khóa) và xóa hồ sơ được; xóa hồ sơ xóa luôn kết quả học (khóa ngoại `on delete cascade`). Mọi form admin kiểm CSRF như PRF-08. | unit |
| PRF-14 | (Sửa 12/2026, GGL-15: thêm `POST /bo-me` và lượt quay về từ Google.) `POST /api/session/family`, `POST /api/session/login` và `POST /admin` bị giới hạn số lần theo IP bằng binding `LOGIN_LIMITER`; vượt giới hạn thì 429. IP chỉ dùng làm khóa đếm, không lưu. | unit |
| PRF-21 | Giới hạn của PRF-14 vẫn áp dụng khi đường dẫn viết kiểu khác mà vẫn tới cùng route: mã hóa `%` một hay nhiều lớp, thừa dấu `/`, hoặc qua đường dữ liệu `/_next/data/<BUILD_ID>/….json` mà OpenNext tự viết lại (BUILD_ID là công khai). Đường dẫn mã hóa sai không làm worker lỗi. Lỗi đã gặp: worker so đường dẫn thô, còn OpenNext từ bản aws 4.3.1 giải mã trước khi định tuyến, nên `/%61dmin` tới được trang đăng nhập mà không bị đếm. | unit |
| PRF-22 | Trên bản build Cloudflare thật (chạy trong workerd), gửi POST sai liên tiếp tới mỗi cách viết đường dẫn ở PRF-21 thì không tới handler (404, 308) hoặc gặp 429; không cách nào thử mãi được. Test này bắt lỗi khi một bản OpenNext mới định tuyến khác đi. | sau cf:build |
| PRF-23 | Lỗi đã gặp (BH-40): gửi 12 mã PIN của bé song song thì cả 12 mã đều được kiểm, vì đọc số lần sai rồi mới ghi. Nay mỗi lượt giữ chỗ bằng một lệnh ghi có điều kiện (số đếm, hạn khóa như lúc đọc) **trước** khi kiểm mã; lượt không giữ được chỗ thì 409, không kiểm mã. PIN đúng thì đặt lại số đếm về 0, trừ khi lượt khác vừa ghi tiếp (không gỡ khóa của lượt đó). Kiểm theo mã băm đang lưu lúc giữ chỗ. Mã băm không nằm trong URL nào. | unit |
| PRF-24 | Lỗi đã gặp (PHA-01): nhập PIN 6 chữ số trên màn 360 px thì hàng chấm đẩy trang cuộn ngang. Nhập đủ 6 số ở 360 × 640 thì trang không cuộn ngang và nút Delete nằm trọn trong màn hình. | e2e |
| PRF-15 | Khi mở `/` chưa đăng nhập thì thấy ô nhập mã gia đình; nhập đúng thì thấy các hồ sơ; chọn hồ sơ, nhập PIN thì vào sảnh có tên bé. | e2e |

### Chế độ thử nhanh không cần PIN (tạm thời)

Bố mẹ muốn vào thử game nhanh mà không phải nhập PIN. Bật bằng biến `SKIP_PIN` = `1` đặt ở Cloudflare > Workers & Pages >
ken-kid-labs > Settings > Variables and Secrets (chọn loại Secret để mỗi lần deploy không bị xóa); khôi phục PIN bằng cách xóa
biến đó. Không đặt trong `wrangler.jsonc` (PLT-02 giữ `vars` rỗng). Mã gia đình **vẫn giữ** (nhập một lần mỗi máy, cookie 30 ngày)
để tên các bé không lộ ra Internet và người lạ không ghi được kết quả. PIN đã lưu trong Supabase không bị xóa hay đổi.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| PRF-16 | Khi `SKIP_PIN` đúng bằng `"1"` thì `POST /api/session/family` (mã đúng) và `GET /api/profiles` trả thêm `pinRequired: false`; khi `SKIP_PIN` vắng hoặc giá trị khác (`"0"`, `"true"`, `""`) thì phản hồi giữ nguyên như PRF-01, PRF-02 (không có trường `pinRequired`). | unit |
| PRF-17 | Khi `SKIP_PIN = "1"`, có cookie gia đình hợp lệ và `profileId` là UUID của hồ sơ có thật thì `POST /api/session/login` không cần `pin` (thiếu hoặc rỗng) vẫn trả 200 và đặt cookie `kl_kid` như PRF-03; không đọc `pin_hash`, không đổi số lần sai. | unit |
| PRF-18 | Khi `SKIP_PIN = "1"` mà thiếu cookie gia đình thì vẫn 401; hồ sơ không tồn tại thì 401; `profileId` sai dạng thì 400; request khác trang thì 403. Khi `SKIP_PIN` tắt thì login thiếu PIN trả 400 như cũ. | unit |
| PRF-20 | Cookie `kl_kid` cấp ở chế độ không PIN được ký với nhãn riêng: khi `SKIP_PIN` còn bật thì `/api/me` nhận; khi `SKIP_PIN` đã tắt thì `/api/me` trả 401 (bé phải đăng nhập lại bằng PIN). Cookie cấp bằng PIN đúng vẫn hợp lệ ở cả hai chế độ. | unit |
| PRF-19 | Khi `/api/profiles` trả `pinRequired: false` thì trên trang `/` chọn hồ sơ là vào thẳng sảnh, không hiện bàn phím PIN; khi không có trường đó thì vẫn hỏi PIN như PRF-15. | e2e |

## Bảo mật và dữ liệu cá nhân

- Supabase chỉ được gọi từ máy chủ bằng `SUPABASE_SECRET_KEY`; bảng bật RLS, không có quyền cho `anon`.
- `SESSION_SECRET`, `FAMILY_CODE`, `ADMIN_PASSWORD` là Secret trên Cloudflare, không nằm trong repo hay `wrangler.jsonc`.
- Trang tĩnh không chứa tên các bé; tên chỉ trả qua API sau khi nhập mã gia đình.

- `SKIP_PIN` chỉ bỏ PIN, không bỏ mã gia đình, không bỏ giới hạn số lần (PRF-14) hay kiểm khác trang (PRF-08). Đây là chế độ
  tạm để thử nghiệm: khi các bé dùng thật thì xóa biến `SKIP_PIN` trên Cloudflare để bật lại PIN, không cần sửa code.

## Câu hỏi còn mở

- Có cần khóa cả trang tĩnh bằng middleware không: hiện trang tĩnh không chứa dữ liệu nào của bé, nên chưa cần.
