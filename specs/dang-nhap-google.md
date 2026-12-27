# Spec: Đăng nhập Gmail, mỗi email quản lý các con của nhà mình

- **Mã tiền tố:** `GGL`
- **Trạng thái:** đã duyệt (requirement và lựa chọn "Mỗi email chỉ thấy con mình", 26/12/2026)
- **File liên quan:** `lib/server/google.ts`, `lib/server/homes.ts`, `lib/server/family-page.ts`, `lib/server/session.ts`,
  `lib/server/profiles.ts`, `lib/server/admin.ts`, `app/api/session/google/*`, `app/bo-me/route.ts`,
  `components/Home.tsx`, `worker/rate-limit.ts`, `supabase/migrations/0014_homes.sql`

**Sửa 12/2026 (chủ dự án chọn "Mở hoàn toàn", 26/12):** Gmail nào đăng nhập được Google cũng vào được Kids Lab. Email
chưa khai trong `GOOGLE_HOMES` được tự tạo một nhà riêng (GGL-23..28). Muốn đóng lại thì đặt Secret `GOOGLE_OPEN=0` (`false`, `off`, `no` cũng được). Đang mở thì bỏ email khỏi `GOOGLE_HOMES` chỉ cắt quyền vào nhà đó; email ấy đăng nhập lại được và nhận một nhà mới, trống.

**Sửa 12/2026 (chủ dự án yêu cầu 27/12: đăng nhập rồi mới chơi, bé không cần PIN):** khi đăng nhập Google đã cấu hình thì
mã gia đình tắt và bé không nhập PIN (GGL-32..35). Chưa cấu hình Google thì vẫn như cũ.

## Mục tiêu

Bố mẹ đăng nhập bằng Gmail trên máy của bé thay cho mã gia đình, rồi tự quản lý hồ sơ của nhiều con ở trang "Bố mẹ".
Mỗi nhà chỉ thấy và chỉ sửa được con của nhà mình. Bé chọn hồ sơ là vào chơi, không nhập PIN (Sửa 12/2026, xem GGL-32..35).

## Danh sách email được vào

Secret `GOOGLE_HOMES` trên Cloudflare, mỗi dòng (hoặc cách nhau bằng dấu `;`) là một nhà: số nhà, dấu `:`, các email cách nhau
bằng dấu phẩy. Ví dụ `1: me@gmail.com, bo@gmail.com`. Nhà 1 là nhà đang có các hồ sơ cũ và là nhà của mã gia đình. Số nhà
viết rõ trong danh sách, nên xóa hay đổi chỗ một dòng không làm nhà này thấy con của nhà khác.

## Ngoài phạm vi

- Bé tự đăng nhập bằng Google; mời nhau qua email; chuyển hồ sơ từ nhà này sang nhà khác.
- Icon nhân vật vẫn dùng chung cho mọi nhà, chỉ sửa ở `/admin`.
- Phòng chờ và đấu hai người (đợt sau).

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| GGL-01 | Khi thiếu `GOOGLE_CLIENT_ID` hoặc `GOOGLE_CLIENT_SECRET`, hoặc đã đóng đăng ký (`GOOGLE_OPEN=0`) mà `GOOGLE_HOMES` không có nhà nào hợp lệ (Sửa 12/2026), thì mọi thứ chạy như cũ: `GET /api/profiles` không có trường `google`, trang đầu không có nút Google, `/api/session/google` trả 404. Nút chỉ hiện khi cả phần còn lại (Supabase, khóa phiên) cũng đủ. | unit, e2e |
| GGL-02 | `GOOGLE_HOMES` (tùy chọn khi mở đăng ký): nhà là số 1–99, email không phân biệt hoa thường. Dòng sai dạng bị bỏ qua. Địa chỉ `@gmail.com` không phân biệt dấu chấm, vì Gmail coi là một. Email nằm ở hai nhà thì không vào được nhà nào; cùng số nhà ở hai dòng thì gộp lại. | unit |
| GGL-03 | Khi mở `GET /api/session/google` thì trình duyệt được chuyển (303) tới `https://accounts.google.com/o/oauth2/v2/auth` với `response_type=code`, `scope=openid email`, `prompt=select_account`, `state`, `nonce` ngẫu nhiên, PKCE `S256` và địa chỉ quay về `/api/session/google/callback` của chính trang; cookie tạm `kl_google` có chữ ký, `HttpOnly`, `Secure`, `SameSite=Lax`, hạn 10 phút. URL không chứa khóa bí mật. | unit |
| GGL-04 | Khi Google quay về với `state` khớp cookie tạm thì máy chủ đổi `code` lấy `id_token` trực tiếp với `https://oauth2.googleapis.com/token` và chỉ nhận khi `iss`, `aud`, `exp`, `nonce` đúng và `email_verified` là `true`. Thiếu cookie, `state` sai, cookie bị sửa hay quá hạn thì trả 400 và không gọi Google. | unit |
| GGL-05 | Khi email có trong danh sách thì đặt cookie `kl_home` (`HttpOnly`, `Secure`, `SameSite=Strict`, 30 ngày), xóa `kl_family`, `kl_kid`, `kl_google`, rồi mở trang đầu. Nhà chưa có mã PIN bố mẹ thì mở thẳng `/bo-me` để đặt, trước khi bé cầm máy. Trang trung gian là HTML 200 (không phải chuyển hướng), vì cookie `Strict` không được gửi theo chuỗi chuyển hướng từ Google. | unit |
| GGL-06 | Khi đã đóng đăng ký (`GOOGLE_OPEN=0`, Sửa 12/2026) mà email không có trong danh sách (hoặc, kể cả khi đang mở, chưa được xác minh, hoặc là địa chỉ không do Google quản lý: không phải `@gmail.com` và không có `hd`) thì trả 403 với thông báo dễ hiểu bằng tiếng Việt, không đặt phiên, không ghi gì vào Supabase, và trang không in lại email. Bấm hủy ở Google thì có trang báo và nút quay lại. | unit |
| GGL-07 | Khi một email khai tay bị bỏ khỏi `GOOGLE_HOMES` hoặc chuyển sang nhà khác thì `kl_home` của máy đó, và phiên `kl_kid` của bé đăng nhập từ máy đó, hết hiệu lực ngay ở lần gọi kế tiếp. Dữ liệu của các bé vẫn còn. Đổi `SESSION_SECRET` cũng làm hết hiệu lực. | unit |
| GGL-08 | `GET /api/profiles` và `POST /api/session/login` chỉ thấy hồ sơ của nhà đang đăng nhập: mọi câu gọi Supabase có lọc `home=eq.<số nhà>`; đưa mã hồ sơ của nhà khác thì 401 như hồ sơ không tồn tại, không đổi số lần sai PIN của bé nhà đó. | unit |
| GGL-09 | (Sửa 12/2026, xem GGL-32..35.) Mã gia đình vẫn dùng được và chỉ mở nhà 1. Cookie `kl_family`, `kl_kid` đã cấp trước bản này vẫn dùng được. Nhập mã gia đình thì xóa `kl_home` và phiên bé của nhà trước. Cookie `kl_home` không hợp lệ thì không được coi là nhà 1. | unit |
| GGL-10 | Trang `/bo-me` chỉ mở với `kl_home` hợp lệ; chỉ có mã gia đình hoặc chưa đăng nhập thì thấy nút đăng nhập Google, không gọi Supabase. | unit |
| GGL-11 | Lần đầu vào `/bo-me` thì đặt mã PIN bố mẹ 6 chữ số (nhập hai lần giống nhau), lưu dạng đã băm. Đã có mã rồi thì không ai đặt đè được bằng form này, kể cả hai máy gửi cùng lúc. Những lần sau phải nhập đúng mã mới thấy tên các bé. | unit |
| GGL-12 | Nhập sai mã PIN bố mẹ 5 lần thì khóa 15 phút (423), đúng mã cũng không vào được trong lúc khóa; gửi nhiều mã cùng lúc cũng chỉ được kiểm 5 mã. Phiên mở khóa `kl_parent` chỉ gửi tới `/bo-me`, hạn 30 phút, gắn với nhà; đổi mã PIN bố mẹ thì mọi phiên cũ hết hiệu lực. Nút về trang của bé khóa luôn trang này; bé đăng nhập, nhập mã gia đình hay đăng nhập Google lại cũng khóa. | unit |
| GGL-13 | (Sửa 12/2026, LVL-02, LVL-03: lớp 1–9 và level từng trò.) (Sửa 12/2026, xem GGL-32..35.) Ở `/bo-me`, bố mẹ thêm con (biệt danh, lớp, màu, PIN; tối đa 10 con mỗi nhà), sửa biệt danh và lớp, đổi PIN, mở khóa, xem tiến bộ, xóa hồ sơ (phải đánh dấu xác nhận). Dữ liệu sai thì 400 và không ghi gì; biệt danh được escape. | unit |
| GGL-14 | Ở `/bo-me`, dùng mã hồ sơ của nhà khác thì không xem được (404) và không sửa, không xóa được: mọi lệnh ghi có lọc `home=eq.<số nhà>` và trả 404 khi không trúng dòng nào. Số nhà lấy từ cookie đã ký, không nhận từ form hay URL. | unit |
| GGL-15 | Mọi POST của tính năng này từ chối request từ trang khác (403). `/bo-me` và lượt quay về từ Google cũng bị giới hạn số lần theo IP như PRF-14, kể cả khi viết đường dẫn kiểu khác (PRF-21). | unit, sau cf:build |
| GGL-16 | Nút đăng xuất Google nằm ở `/bo-me` (dùng được cả khi chưa mở khóa), không nằm ở màn của bé để tránh bấm nhầm: xóa `kl_home`, `kl_family`, `kl_kid`, `kl_parent` trên máy đó. | unit |
| GGL-17 | `/admin` thấy các bé của mọi nhà, có ghi số nhà, thêm được hồ sơ vào nhà chọn trước (mặc định nhà 1) và đặt lại được mã PIN bố mẹ của một nhà khi quên (đồng thời mở khóa). | unit |
| GGL-18 | Không lưu email, tên, ảnh hay mã tài khoản Google vào Supabase, log hay phản hồi; `id_token` và `access_token` không được giữ. Cookie `kl_home` chỉ chứa số nhà và một dấu đối chiếu của email tính bằng khóa bí mật. | unit |
| GGL-19 | Migration `0014` thêm bảng `kid_homes` (số nhà, mã PIN đã băm, số lần sai, hạn khóa) và cột `kid_profiles.home` mặc định 1; hồ sơ cũ thuộc nhà 1; không xóa hay sửa dữ liệu cũ, bản web đang chạy vẫn dùng được. Bảng mới bật RLS, không policy, chỉ `service_role` dùng được. | unit |
| GGL-20 | (Sửa 12/2026, xem GGL-32..35.) Trang đầu khi đã cấu hình Google: nút "Sign in with Google" ở trên, mã gia đình ở dưới; màn chọn hồ sơ có liên kết "Parents · Bố mẹ" tới `/bo-me`, kể cả trên máy vào bằng mã gia đình (ở đó bố mẹ đăng nhập Google). Biệt danh dài 20 ký tự viết liền không làm trang cuộn ngang. | e2e |
| GGL-21 | `/parents` và README nói rõ: đăng nhập Google chỉ hỏi email để đối chiếu, không lưu email; ai xem được dữ liệu của bé; quên mã PIN bố mẹ thì làm gì. | e2e, unit |
| GGL-22 | `/bo-me` và các trang của lượt đăng nhập Google có header như `/admin`: CSP `default-src 'none'`, `no-store`, `noindex`, không cho nhúng; không có JavaScript. | unit |
| GGL-23 | Khi một email chưa khai đăng nhập lần đầu (đang mở đăng ký) thì tạo một nhà mới số từ 100 trở lên rồi mở `/bo-me` để đặt mã PIN bố mẹ; các lần sau cùng email vào đúng nhà đó. Hai email khác nhau luôn ở hai nhà, không thấy con của nhau, cũng không thấy nhà 1. | unit |
| GGL-24 | Migration `0015` nới số nhà tới 32767 và thêm cột `kid_homes.owner_tag` (duy nhất): dấu của email tính bằng khóa bí mật, không suy ngược ra email được. Không lưu email, mã tài khoản hay tên; không xóa hay sửa dữ liệu cũ. | unit |
| GGL-25 | Tối đa 500 nhà tự tạo đang có; số của nhà đã xóa được dùng lại (nhỏ nhất trước). Đầy thì email mới nhận 403 kèm lời báo dễ hiểu, không ghi gì; nhà đã có vẫn vào được. | unit |
| GGL-26 | Phiên của nhà tự tạo được kiểm với cơ sở dữ liệu ở mỗi lần gọi: nhà đã bị xóa, đổi chủ, hoặc đã đặt `GOOGLE_OPEN=0` thì hết hiệu lực. | unit |
| GGL-27 | Trang `/privacy` (công khai, tiếng Việt và tiếng Anh) nói rõ ghi gì, không ghi gì, ai xem được (kể cả người quản lý Kids Lab), và cách xóa; trang đầu và `/parents` có liên kết tới đó. | e2e |
| GGL-28 | `/admin` đặt lại được mã PIN bố mẹ cho cả nhà tự tạo; thêm hồ sơ từ `/admin` vẫn chỉ vào nhà 1–99. Với số từ 100, chỉ đặt được cho nhà đã có, không tạo nhà mới. | unit |
| GGL-29 | Nhà tự tạo (từ 100) bị giới hạn lượng ghi ngay trong cơ sở dữ liệu (`kid_usage`, trigger trên `kid_attempts`, `kid_battles`, `kid_reviews`): tối đa 1000 dòng mỗi nhà mỗi ngày và 300 000 dòng cho tất cả nhà tự tạo. Nhà 1–99 không bị giới hạn. | unit (nội dung SQL); trigger thử tay trên Postgres |
| GGL-30 | Ở `/bo-me` đã mở khóa, nhà tự tạo có nút "Xóa cả nhà" (phải đánh dấu xác nhận): xóa mọi hồ sơ, kết quả và dòng nhà, rồi đăng xuất. Nhà 1–99 không có nút này và không xóa được. | unit |
| GGL-31 | `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` dán dính khoảng trắng, xuống dòng hay ký tự ẩn thì được bỏ đi trước khi dùng. Lỗi đã gặp: Client ID trên Cloudflare dính dấu xuống dòng nên Google báo "The OAuth client was not found". | unit |
| GGL-32 | Khi đăng nhập Google dùng được thì muốn chơi phải đăng nhập Google: `POST /api/session/family` trả 403 (vẫn nằm trong giới hạn số lần đăng nhập), cookie `kl_family` và phiên bé không gắn nhà Google không còn giá trị, `GET /api/profiles` lúc chưa đăng nhập có `familyCode: false`, trang đầu chỉ có nút Google. | unit, e2e |
| GGL-33 | Máy đã đăng nhập Google thì bé chọn hồ sơ là vào chơi: danh sách có `pinRequired: false`, đăng nhập bé không cần PIN, không đọc `pin_hash`, không đổi số lần sai. | unit |
| GGL-34 | Nhà chưa đặt mã PIN bố mẹ thì `GET /api/profiles` có `setup: true` và trang đầu chuyển sang `/bo-me` để đặt trước khi chơi. | unit, e2e |
| GGL-35 | Ở `/bo-me`, thêm con chỉ cần biệt danh, lớp, màu; không còn chỗ đặt hay đổi PIN của bé. | unit |

## Bảo mật và dữ liệu cá nhân

- Email chỉ dùng trong bộ nhớ lúc đăng nhập, so với `GOOGLE_HOMES` (hoặc tính dấu `owner_tag`) rồi bỏ. Đổi `SESSION_SECRET` thì nhà tự tạo mất liên kết với email: bố mẹ đăng nhập lại sẽ được nhà mới, dữ liệu cũ chỉ còn thấy ở `/admin`. So với bản requirement đã bớt một thứ: không lưu mã
  tài khoản Google, vì danh sách email được kiểm lại ở mỗi lần gọi nên không cần nữa.
- Máy của bé đã đăng nhập Google, nên trang bố mẹ cần thêm mã PIN 6 số riêng.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_HOMES` là Secret trên Cloudflare, chỉ đọc trong `lib/server/`.

## Câu hỏi còn mở

- Dùng lại số nhà của một nhà đã bỏ thì người mới thấy con của nhà cũ: xóa các hồ sơ đó ở `/admin` trước, hoặc dùng số mới.
