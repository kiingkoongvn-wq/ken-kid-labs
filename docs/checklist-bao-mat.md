# Checklist bảo mật

Dùng khi review mọi pull request (agent `security-reviewer`, `secrets-and-config-auditor`, `dependency-auditor`
và người review). Chỉ cần đi qua mục mà diff đụng tới, nhưng phải ghi rõ mục nào đã xem.
Checklist viết theo nguyên tắc, áp dụng cho Next.js trên Cloudflare Workers.

Mỗi lỗi tìm được phải kết thúc bằng một **test đỏ** (theo `specs/README.md`), không chỉ một dòng sửa.

## A01 Kiểm soát truy cập (Broken Access Control)

- [ ] Mọi trang/API riêng tư kiểm phiên **ở server** trước khi đọc dữ liệu (Function, route handler, server action, middleware).
- [ ] Không dựa vào việc ẩn nút hay đường dẫn khó đoán để bảo vệ dữ liệu.
- [ ] Tham số từ client (`id`, `limit`, `ip`, filter) không mở rộng được quyền; có giới hạn trên (`MAX_ROWS`).
- [ ] Bảng Supabase mới có RLS (xem mục Supabase).

## A02 Cấu hình sai (Security Misconfiguration)

- [ ] Header bảo mật còn đủ (xem mục Header).
- [ ] Lỗi trả cho người dùng không chứa stack trace, câu SQL, URL Supabase hay khóa.
- [ ] Trang admin có `noindex`, `Cache-Control: no-store`, bị chặn trong `robots.txt`.
- [ ] Không bật chế độ debug/dev trên bản build; `_routes.json`/`next.config.*` không mở thêm đường ngoài ý muốn.

## A03 Chuỗi cung ứng phần mềm (Software Supply Chain Failures)

- [ ] `npm audit --audit-level=high` sạch (CI chạy tự động).
- [ ] Thư viện mới có lý do, đúng tên, còn bảo trì, `package-lock.json` được commit (agent `dependency-auditor`).
- [ ] Action GitHub ghim phiên bản; workflow chỉ quyền `contents: read`, không `pull_request_target`.
- [ ] Script/CSS từ CDN bên ngoài: hạn chế, có `integrity` (SRI) nếu là script.

## A04 Lỗi mật mã (Cryptographic Failures)

- [ ] So sánh mật khẩu/chữ ký theo thời gian cố định.
- [ ] Phiên ký bằng HMAC-SHA-256 với khóa bí mật đủ dài; không tự chế thuật toán, không `Math.random()` cho token.
- [ ] Chỉ HTTPS; HSTS bật.

## A05 Injection (gồm XSS)

- [ ] Dữ liệu người dùng vào HTML luôn được escape (`esc()`, hoặc JSX mặc định); cấm `innerHTML`, `set:html`,
      `dangerouslySetInnerHTML` với dữ liệu lạ.
- [ ] Truy vấn Supabase/PostgREST: giá trị filter được `encodeURIComponent`, không ghép chuỗi SQL; dùng RPC tham số hóa.
- [ ] Không đưa dữ liệu người dùng vào header (`Location`, `Set-Cookie`) hay đường dẫn file mà không kiểm.

## A06 Thiết kế không an toàn (Insecure Design)

- [ ] Có giới hạn: số dòng trả về, độ dài trường (khớp `check` trong `schema.sql`), thời hạn phiên, thời gian giữ dữ liệu.
- [ ] Ít quyền nhất: code chỉ dùng khóa `sb_secret_` khi thật sự cần, ưu tiên khóa publishable + RLS.
- [ ] Form công khai (liên hệ) có chống spam/rate limit trước khi lên thật.

## A07 Lỗi xác thực (Authentication Failures)

- [ ] Sai mật khẩu không cho biết thêm thông tin; phản hồi không phụ thuộc thời gian so sánh.
- [ ] Đổi `ADMIN_PASSWORD` thì phiên cũ mất hiệu lực.
- [ ] Đăng xuất xóa cookie (`Max-Age=0`). Không lưu mật khẩu ở `localStorage`/`sessionStorage`.

## A08 Toàn vẹn phần mềm và dữ liệu (Software or Data Integrity Failures)

- [ ] Mọi request đổi trạng thái (POST đăng nhập, xóa, gửi form) kiểm CSRF (xem mục CSRF).
- [ ] Không `eval`, `new Function`, không deserialize dữ liệu lạ.
- [ ] Bản build chỉ đến từ CI/Cloudflare trên `main`; không deploy tay từ máy cá nhân.

## A09 Log và cảnh báo (Security Logging and Alerting Failures)

- [ ] Lỗi server được log đủ để điều tra (mã lỗi, đường dẫn), **không** log mật khẩu, cookie, khóa, nội dung tin nhắn.
- [ ] IP trong log chỉ khi cần và theo thời hạn giữ dữ liệu (xem mục dữ liệu IP).

## A10 Xử lý ngoại lệ (Mishandling of Exceptional Conditions)

- [ ] Lỗi Supabase/mạng/thiếu biến môi trường thì **fail closed**: không cho vào admin, không trả dữ liệu nửa vời.
- [ ] Ghi lượt truy cập lỗi không làm hỏng trang của khách (middleware nuốt lỗi một cách có chủ đích, có test).
- [ ] Input lạ (JSON sai, chuỗi rất dài, ký tự điều khiển) không làm Function ném lỗi 500 lộ thông tin.

## Supabase và RLS

- [ ] Mọi bảng `public` có `alter table … enable row level security`.
- [ ] Policy tối thiểu: khách chỉ `select` bài `is_published = true`, chỉ `insert` tin liên hệ, không đọc `visits`.
- [ ] `revoke` quyền thừa của `anon`/`authenticated`; không `grant all`, không `to public`.
- [ ] Hàm `security definer` có `set search_path = ''` (hoặc schema cố định).
- [ ] Test trong `tests/unit/data-protection.test.js` được cập nhật cùng `schema.sql`.

## Route handler (Cloudflare Functions, Next.js)

- [ ] Kiểm phương thức HTTP; phương thức không hỗ trợ trả 405.
- [ ] Đọc và kiểm input (kiểu, độ dài) trước khi dùng; trả lỗi 4xx rõ ràng, không lộ chi tiết.
- [ ] Next.js: route handler/server action không tin `searchParams`/form data; server action kiểm phiên bên trong;
      biến bí mật chỉ ở code server, không import vào client component (`'use client'`).
- [ ] Cloudflare: Function không bị copy vào `dist/`; `_routes.json` chỉ gọi Function khi cần.

## Cookie và phiên

- [ ] Cookie phiên: `HttpOnly; Secure; SameSite=Strict` (hoặc `Lax` có lý do), `Path` hẹp nhất, `Max-Age` hữu hạn.
- [ ] Giá trị cookie được ký và kiểm chữ ký + hạn ở server; cookie bị sửa thì không vào được.
- [ ] Không đặt dữ liệu nhạy cảm trong cookie không mã hóa.

## CSRF

- [ ] Request đổi trạng thái kiểm `Origin` hoặc `Sec-Fetch-Site` cùng trang; `Origin: null` xử lý đúng (xem lỗi #4).
- [ ] Không có thao tác đổi trạng thái bằng GET (trừ đăng xuất có chủ đích).
- [ ] Next.js server action: vẫn kiểm Origin nếu bật `allowedOrigins`; không nới lỏng mặc định.

## XSS

- [ ] Xem A05. Thêm: dữ liệu khách hiển thị trong admin (user agent, referer, đường dẫn) được escape.
- [ ] CSP: không thêm `unsafe-eval`; trang admin giữ `default-src 'none'`.
- [ ] Link do người dùng nhập chỉ cho `http:`/`https:` (chặn `javascript:`).

## Khóa bí mật và biến môi trường

- [ ] Không khóa thật trong repo, kể cả lịch sử git (gitleaks trong CI, `.gitleaks.toml`).
- [ ] `SUPABASE_SECRET_KEY`, `ADMIN_PASSWORD` chỉ ở code server; không tiền tố `PUBLIC_`, `NEXT_PUBLIC_`, `VITE_`.
- [ ] Biến mới có trong `.env.example` với giá trị trống; `.gitignore` chặn `.env*`, `.dev.vars`.
- [ ] Khóa từng lộ thì **xoay khóa** trên Supabase/Cloudflare, không chỉ xóa commit.
- [ ] Bản build (`dist/`, `.next/static`) không chứa tên hay giá trị khóa (test `SEC-04`).

## Header bảo mật

- [ ] Trang công khai (`public/_headers`, hoặc `headers()` trong `next.config.*`): `X-Content-Type-Options`,
      `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`, HSTS, CSP (spec `HDR`).
- [ ] Phản hồi của Function/route handler tự đặt header (Cloudflare không áp `_headers` cho Function).
- [ ] Trang admin: `Cache-Control: no-store`, `X-Robots-Tag: noindex`, CSP chặt.

## Dữ liệu IP và quyền riêng tư (APPI, GDPR)

IP là thông tin có thể nhận diện cá nhân: theo GDPR là dữ liệu cá nhân; theo APPI (Nhật) có thể là thông tin cá nhân
hoặc "thông tin liên quan đến cá nhân" khi kết hợp với dữ liệu khác.

- [ ] Chỉ thu dữ liệu cần (mục đích ghi rõ ở đoạn "Quyền riêng tư" chân trang và README).
- [ ] Có thời hạn giữ và xóa tự động (`RETENTION_DAYS`); thay đổi thời hạn phải cập nhật thông báo.
- [ ] Chỉ admin xem được; không đưa IP ra trang công khai, log CI hay công cụ bên thứ ba.
- [ ] Thu thêm loại dữ liệu mới (vị trí, email, cookie theo dõi) thì cập nhật thông báo quyền riêng tư trước khi lên thật,
      xem có cần đồng ý (consent) của khách không.
- [ ] Test và fixture chỉ dùng IP dải tài liệu (`203.0.113.x`, `198.51.100.x`).

## Thư viện phụ thuộc

- [ ] Xem A03. Dependabot mở PR hằng tuần: mỗi PR vẫn phải CI xanh, nâng major thì chạy agent `dependency-auditor`.
- [ ] Lỗ hổng mức moderate trong thư viện chỉ chạy lúc build: ghi lại, theo dõi, không ép `npm audit fix --force`.
