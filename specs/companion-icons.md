# Spec: Bố mẹ tải icon nhân vật hỗ trợ lên ở /admin

- **Mã tiền tố:** `ICO`
- **Trạng thái:** nháp
- **File liên quan:** `supabase/migrations/0008_companion_icons.sql`, `supabase/migrations/0016_companion_names.sql`, `lib/server/icon-image.ts` (kiểm tra và làm sạch ảnh),
  `lib/server/icons.ts` (đọc/ghi bảng, hai API), `lib/server/admin.ts` (trang `/admin?view=icons`), `app/api/companion-icons/**`,
  `lib/game/companions.ts` (tên, dạng), `components/Companion.tsx`, `components/useCompanionIcons.ts`.

## Mục tiêu

Bố mẹ muốn tự chọn hình nhân vật cho bé (ví dụ nhân vật bé thích) thay cho hình vẽ sẵn. Ở `/admin` có trang "Icon nhân vật" với
12 ô (4 nhân vật × 3 dạng tiến hóa): tải ảnh lên là game dùng ảnh đó thay hình mặc định ở đúng dạng đó; bấm "Về mặc định" để
quay lại hình vẽ sẵn. Ô nào chưa tải thì game vẫn dùng hình vẽ sẵn.

Sửa 12/2026 (ICO-13..17): 12 ô là 12 nhân vật riêng, đặt tên tự do; chữ "dạng" và "tiến hóa" ở các tiêu chí cũ chỉ là số thứ tự ô.

## Ngoài phạm vi

- Ảnh động (GIF), SVG, ảnh theo từng biểu cảm (một ảnh dùng cho cả `happy`, `thinking`, `cheer`), cắt/xoay ảnh trong trình duyệt.
- Bé tự tải ảnh; chỉ bố mẹ đã đăng nhập `/admin` mới tải được.
- Thêm thư viện, Supabase Storage hay R2 (ảnh lưu trong một bảng Postgres, mỗi ô tối đa 200 KB).
- Đổi cách chấm, dữ liệu kết quả học hay lời thoại của nhân vật. (Sửa 12/2026: tên đổi được, xem ICO-13..17.)
- Thêm hay bớt nhân vật (vẫn 12 ô); đổi game mà mỗi nhân vật xuất hiện.
- Tên và icon riêng cho từng nhà: chủ trang `/admin` đặt chung cho mọi nhà, như icon hiện nay.
- Kiểm tra bản quyền hình do bố mẹ tải lên: đó là quyết định của bố mẹ, ảnh chỉ hiện trong ứng dụng gia đình sau mã gia đình.

## Tiêu chí chấp nhận

### Dữ liệu

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| ICO-01 | Migration `0008_companion_icons.sql` tạo bảng `public.companion_icons(name, stage, mime, data, updated_at)` khóa chính `(name, stage)`; ràng buộc `name` ∈ {Aquo, Fuwa, Mebu, Pip}, `stage` 1–3, `mime` ∈ {image/png, image/jpeg, image/webp}, `data` (base64) dài ≤ 300000 ký tự; bật RLS, không chính sách cho `anon`/`authenticated`, chỉ cấp quyền cho `service_role`. | unit |

### Kiểm tra và làm sạch ảnh (`sanitizeIcon(bytes)`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| ICO-02 | Chỉ nhận PNG, JPEG, WebP, nhận biết bằng byte đầu của file (không tin tên file hay `Content-Type` do trình duyệt gửi). SVG, GIF, HTML, file rỗng, dữ liệu ngẫu nhiên bị từ chối kèm thông báo tiếng Việt. Quá 200 KB (204800 byte) bị từ chối. | unit |
| ICO-03 | Ảnh phải đọc được và đủ: PNG có IHDR và IEND, JPEG có SOI và EOI, WebP có RIFF/WEBP khớp kích thước; rộng và cao mỗi chiều từ 16 đến 2048 điểm ảnh (đọc từ IHDR, SOF, VP8/VP8L/VP8X). Ảnh cụt, hỏng hay ngoài khoảng kích thước bị từ chối; WebP động hoặc không có dữ liệu ảnh (không có chunk VP8/VP8L) cũng bị từ chối. PNG động (APNG) chỉ giữ khung hình tĩnh vì chunk `acTL` bị bỏ. | unit |
| ICO-04 | Metadata bị xóa trước khi lưu: PNG chỉ giữ IHDR, PLTE, tRNS, IDAT, IEND (bỏ tEXt, iTXt, zTXt, eXIf, tIME, pHYs…); JPEG bỏ APP1–APP13, APP15 (Exif, XMP, GPS, IPTC) và COM, giữ APP0 và APP14 (Adobe, chỉ chứa cờ màu); WebP bỏ chunk EXIF và XMP và tắt cờ tương ứng trong VP8X. Ảnh sau khi làm sạch vẫn hợp lệ theo ICO-03, cùng loại ảnh, cùng kích thước điểm ảnh, và không chứa chuỗi `Exif`, `XMP`, `GPS`, `tEXt` nếu ảnh gốc có. | unit |

### Trang admin

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| ICO-05 | (Sửa 12/2026, xem ICO-14, ICO-15: nút "Về mặc định" đổi thành "Về hình mặc định"; 12 ô là 12 nhân vật riêng, không nhóm theo dạng tiến hóa; trang đọc thêm bảng tên.) `GET /admin?view=icons` chưa đăng nhập thì thấy form đăng nhập (401, không gọi Supabase); đã đăng nhập thì thấy 12 ô theo bảng nhân vật (tên dạng như `Aquo`, `Rippo`, `Tsunamo`), mỗi ô ghi "Hình mặc định" hoặc hiện ảnh đang dùng `<img src="/api/companion-icons/<Tên>/<dạng>?v=<số>">`, có form tải (`enctype="multipart/form-data"`, `accept="image/png,image/jpeg,image/webp"`) và nút "Về mặc định" khi đã có ảnh. Trang có header như mọi trang admin (`no-store`, `noindex`, `default-src 'none'`) cộng thêm đúng `img-src 'self'`, không script; trang bảng hồ sơ và trang tiến bộ giữ nguyên CSP cũ. Trang hồ sơ có liên kết tới trang này. | unit |
| ICO-06 | `POST /admin` dạng multipart với `action=upload_icon`, `name`, `stage` và file: đúng phiên admin, cùng trang, ảnh hợp lệ thì Supabase nhận đúng một yêu cầu ghi (upsert theo `name,stage`) với ảnh đã làm sạch dạng base64 và `mime` do máy chủ xác định, rồi 303 về `/admin?view=icons`. `name` ngoài bốn nhân vật, `stage` ngoài 1–3, thiếu file, ảnh không hợp lệ (ICO-02..03) thì 400 và không ghi gì. Body quá 300000 byte thì 400 và không đọc hết, không ghi gì. | unit |
| ICO-07 | `POST /admin` với `action=reset_icon`, `name`, `stage` hợp lệ thì xóa đúng một dòng theo `name,stage` rồi 303 về trang icon; `name` hay `stage` sai thì 400 và không gọi Supabase. | unit |
| ICO-08 | Tải lên hay xóa icon mà chưa đăng nhập admin (hoặc phiên hết hạn) thì hiện form đăng nhập, không đọc body, không gọi Supabase; khác trang (`Origin`/`Sec-Fetch-Site`) thì 403 như PRF-08. Tên file người dùng gửi không bao giờ được lưu hay hiện ra. | unit |

### API cho game

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| ICO-09 | (Sửa 12/2026, xem ICO-16: phản hồi có thêm `names`.) `GET /api/companion-icons` không có cookie gia đình hợp lệ thì 401 và không gọi Supabase; có thì trả `{ icons: [{ name, stage, v }] }` chỉ gồm metadata (không có `data`), `v` là số nguyên dương (mili giây của `updated_at`); dòng sai nhân vật hay dạng bị bỏ; `Cache-Control: no-store`. Lỗi Supabase thì 502 thông báo chung. | unit |
| ICO-10 | `GET /api/companion-icons/<name>/<stage>` cần cookie gia đình (401, không gọi Supabase); `name` ngoài bốn nhân vật hay `stage` ngoài 1–3 thì 404 và không gọi Supabase; có ảnh thì trả đúng byte đã lưu với `Content-Type` là một trong ba loại ảnh cho phép, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cache-Control: private, max-age=3600`; không có dòng, hay `mime` lưu không thuộc ba loại cho phép (kể cả `image/svg+xml`), hay dữ liệu không phải base64 hợp lệ thì 404. | unit |

### Trong game

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| ICO-11 | `<Companion>` không có icon tải lên thì cho cùng kết quả như trước (SVG vẽ sẵn, CMP-02..04). Có prop `icon` đúng dạng `/api/companion-icons/<Tên>/<dạng>?v=<số>` thì thay SVG bằng `<img src alt="" aria-hidden="true" width height>` (vẫn trong khung `data-testid="companion"` với `data-companion`, `data-expression`, `data-stage`); `icon` có dạng khác (địa chỉ ngoài, `data:`, `javascript:`, tên hay dạng khác với nhân vật hiện tại) thì bỏ qua và vẽ SVG mặc định. | unit |
| ICO-12 | Khi vào màn chơi, trình duyệt gọi `GET /api/companion-icons` một lần cho mỗi lần tải trang; ô nào có ảnh thì nhân vật đúng tên và đúng dạng dùng ảnh đó, ô khác vẫn dùng SVG mặc định (ví dụ có ảnh dạng 1 nhưng chưa có dạng 2 thì khi tiến hóa lên dạng 2 hiện SVG dạng 2, không dùng lại ảnh dạng 1); API lỗi, 401 hay trả dữ liệu sai dạng thì mọi nhân vật dùng SVG mặc định và game vẫn chơi bình thường, không có lỗi JavaScript chưa bắt (trình duyệt vẫn có thể ghi dòng "Failed to load resource" cho mã 401/5xx, đó không phải lỗi của trang). | e2e |

### Mỗi icon một nhân vật, đặt tên tự do (thêm 12/2026)

Chủ dự án muốn mỗi icon là một nhân vật riêng và đổi tên tùy ý. Mã ô (`name`, `stage`) giữ nguyên trong code, dữ liệu sticker và
địa chỉ ảnh; chỉ tên hiện ra và cách kể chuyện đổi: khi bé đúng liên tiếp thì một nhân vật khác vào chơi cùng, không còn "tiến hóa".

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| ICO-13 | Migration `0016_companion_names.sql` tạo bảng `public.companion_names(name, stage, label, updated_at)` khóa chính `(name, stage)`, cùng ràng buộc `name`, `stage` như ICO-01, `label` dài 1–20 ký tự; bật RLS, không policy, chỉ cấp quyền cho `service_role`; không đụng bảng nào khác. | unit |
| ICO-14 | Trang `/admin?view=icons` hiện 12 nhân vật ngang hàng, không có chữ "tiến hóa" hay "dạng"; mỗi ô có tên đang dùng (tên đã đặt, chưa đặt thì tên mặc định), một câu cho biết nhân vật xuất hiện ở đâu, và form "Lưu tên" với ô nhập điền sẵn tên đang dùng, ghi tên mặc định. Tên luôn được escape. Trang nhắc tên hiện cho mọi bé dùng Kids Lab nên không đặt tên thật của bé. | unit |
| ICO-15 | `POST /admin` với `action=rename_icon`, `name`, `stage`, `label`: tên được cắt khoảng trắng hai đầu, gộp khoảng trắng giữa, chuẩn hóa NFC, cần 1–20 ký tự, nhận chữ có dấu, chữ Nhật, số, emoji; hợp lệ thì đúng một yêu cầu upsert theo `name,stage` rồi 303 về đúng ô đó trên trang icon. Để trống hay trùng tên mặc định thì xóa đúng dòng đó (về tên mặc định). Quá dài, có ký tự điều khiển, ký tự ẩn/đảo chiều chữ hay ký tự trông như trống (trừ U+200D và U+FE0F mà emoji cần), sai `name` hay `stage` thì 400 và không gọi Supabase. Đổi tên không đụng ảnh; nút xóa ảnh ghi "Về hình mặc định" và không đụng tên. Chưa đăng nhập thì 401, khác trang thì 403, đều không gọi Supabase. | unit |
| ICO-16 | `GET /api/companion-icons` trả thêm `names: [{ name, stage, label }]` (chỉ ô đã đặt tên); dòng sai nhân vật, dạng hay tên không hợp lệ theo ICO-15 bị bỏ. Riêng bảng tên lỗi thì trả `names: []` và vẫn đủ icon. Không cookie nhà thì vẫn 401, không gọi Supabase. | unit |
| ICO-17 | Trong game, tên đã đặt thay tên mặc định ở mọi chỗ hiện tên nhân vật: khung nhân vật mới vào chơi (CMP-35), nút chạm nhân vật (HLP-04), rương (STK-05), Sổ sticker (STK-08). Ô chưa có sticker không lộ tên. Dữ liệu tên sai hay API lỗi thì dùng tên mặc định, tên có `<b>` hiện nguyên chữ. Tên 20 ký tự liền không làm trang cuộn ngang ở màn 360 px (lỗi đã gặp khi soát giao diện: rương và khung "joins you!" tràn). Không thêm request nào ngoài `GET /api/companion-icons` đang có. | unit, e2e |

## Bảo mật và dữ liệu cá nhân

- Tên nhân vật (ICO-13..17) do chủ trang `/admin` nhập, hiện cho mọi nhà đã đăng nhập; trang nhắc không dùng tên thật của bé.

- Chỉ bố mẹ đã đăng nhập `/admin` tải được ảnh; mọi POST kiểm CSRF như PRF-08 và dùng phiên admin ký HMAC như PRF-11.
- Ảnh không bao giờ được phục vụ với loại do người dùng khai: máy chủ tự xác định loại từ byte, lưu và trả lại đúng ba loại; không SVG nên không có script trong ảnh; phản hồi ảnh có `nosniff` và CSP `sandbox`.
- Metadata (Exif, GPS, XMP, ghi chú văn bản) bị xóa trước khi lưu (ICO-04), để ảnh chụp từ điện thoại không mang vị trí hay thiết bị.
- Chỉ xem được ảnh khi có cookie gia đình, giống danh sách hồ sơ: người lạ biết địa chỉ trang không xem được ảnh.
- Không lưu tên file gốc, không lưu ai tải; bảng chỉ có `name`, `stage`, `mime`, `data`, `updated_at`.
- Chỉ `SUPABASE_SECRET_KEY` ở máy chủ truy cập bảng; không biến môi trường mới, không thêm thư viện.

## Câu hỏi còn mở

- Một ảnh cho cả ba biểu cảm: có thể thêm hiệu ứng CSS nhẹ cho `cheer` sau này nếu cần.
