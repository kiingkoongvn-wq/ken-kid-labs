# Spec: Điểm số và thống kê tiến bộ theo ngày

- **Mã tiền tố:** `STA`
- **Trạng thái:** nháp (PR B)
- **File liên quan (dự kiến):** `lib/server/stats.ts` (đọc `kid_attempts`, gom theo ngày giờ Nhật, kiểm đầu ra; dùng chung cho bé
  và admin), `app/api/stats/route.ts` (`GET /api/stats`), `app/progress/page.tsx` và `components/Progress.tsx` (trang
  "My Progress"), `components/Home.tsx` (liên kết vào), `lib/server/admin.ts` (xem tiến bộ từng bé), `app/parents/page.tsx`
  (mục "Ghi những gì"). Tên file là gợi ý; test dựa vào hành vi, `data-testid` và URL đã nêu trong tiêu chí.

## Mục tiêu

Cho bé thấy mình tiến bộ qua từng ngày (số câu, tỉ lệ đúng, điểm, chuỗi ngày chơi) bằng trang `/progress` "My Progress"
tiếng Anh, và cho bố mẹ xem biểu đồ theo ngày của từng bé trong trang quản lý `/admin` (tiếng Việt). Mọi số liệu **tính từ
`kid_attempts` có sẵn**; không bảng mới, không migration, không lưu thêm dữ liệu cá nhân.

## Ngoài phạm vi

- Bảng mới, migration, cột mới, biến môi trường mới, cookie mới, khóa `localStorage` mới, đổi `wrangler.jsonc`, `next.config.*`,
  `package.json` hay `package-lock.json` (không thêm thư viện biểu đồ).
- Đổi cách ghi kết quả (`POST /api/attempts`, PRG-xx), lịch ôn, công thức sao hay kỷ lục trên máy (CMP-13..17).
- Bảng xếp hạng giữa các bé, so sánh bé với nhau, xuất file, in, gửi email hay thông báo.
- Thống kê theo tuần, tháng, theo `skill`, `template`, `tier`, mã lỗi hay thời gian làm; chọn khoảng ngày khác 14 ngày.
- Lưu kết quả đã tính (bộ nhớ đệm, bảng tổng hợp); mỗi lần gọi tính lại từ `kid_attempts`.
- Giới hạn số lần gọi theo IP cho `/api/stats` (worker chỉ giới hạn các đường đăng nhập, PRF-14); `/api/stats` theo quy ước
  của `/api/reviews`: chỉ cần cookie bé, đọc có giới hạn số dòng (STA-04).
- Bố mẹ xem kỷ lục trên máy của bé (CMP, vẫn chỉ nằm trên máy).

## Định nghĩa

- **Ngày** là ngày theo giờ Nhật (`Asia/Tokyo`, UTC+9, không đổi giờ mùa hè), dạng `YYYY-MM-DD`, tính từ `created_at`.
  Ví dụ `2026-03-05T14:59:59Z` thuộc ngày `2026-03-05`, còn `2026-03-05T15:00:00Z` thuộc ngày `2026-03-06`.
- **Cửa sổ** là 14 ngày liên tiếp kết thúc ở hôm nay (giờ Nhật), gồm cả hôm nay, xếp từ cũ đến mới.
- **Số câu** (`questions`) là số dòng `kid_attempts` của ngày đó (mỗi dòng là một câu, một bước hay một cặp theo game).
  **Số đúng** (`correct`) là số dòng có `correct = true`. **Tỉ lệ đúng** (`accuracy`) là số nguyên phần trăm
  `round(correct × 100 / questions)`, và `null` khi `questions` = 0. **Điểm** (`points`) = `correct` × 10, cùng công thức với
  `scoreOf` của `lib/game/celebration.ts` (CMP-13); đây là điểm cộng dồn mọi dòng trong ngày, không phải điểm của một bộ.
  **Số game đã chơi** (`games`) là số giá trị `game` khác nhau (0–7) trong ngày.
- **Chuỗi ngày chơi** (`streak`): số ngày liên tiếp có ít nhất một dòng, đếm lùi từ hôm nay; nếu hôm nay chưa có dòng nào thì
  đếm lùi từ hôm qua (chuỗi chưa đứt trong ngày), giống huy hiệu Daily (HUB-08). Chỉ đếm trong cửa sổ nên tối đa 14.
- **Tổng điểm** (`totalPoints`) là tổng `points` của 14 ngày trong cửa sổ. `byGame` là số dòng của từng game trong cửa sổ.

## API: `GET /api/stats`

Đáp ứng 200 có dạng (chỉ số và chuỗi cố định):

```
{ "days": [ { "date": "YYYY-MM-DD", "questions": n, "correct": n, "accuracy": n|null, "points": n, "games": n } ×14 ],
  "streak": n, "totalPoints": n, "totalQuestions": n,
  "byGame": { "math": n, "memory": n, "science": n, "daily": n, "logic": n, "code": n, "reading": n },
  "truncated": bool }
```

## Tiêu chí chấp nhận

### API: quyền truy cập và truy vấn

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STA-01 | Khi `GET /api/stats` không có cookie `kl_kid`, hoặc cookie sai chữ ký, hết hạn, rỗng hay chỉ là một UUID trần thì trả 401 với thông báo chung và không gọi Supabase. Cookie `kl_family` hay `kl_admin` không thay được `kl_kid`. | unit |
| STA-02 | Khi có phiên bé hợp lệ nhưng thiếu cấu hình Supabase thì trả 503 với thông báo chung (như `/api/reviews`), không gọi Supabase. | unit |
| STA-03 | Mã hồ sơ chỉ lấy từ cookie `kl_kid` đã ký: mọi tham số trên URL (`profile_id`, `profileId`, `id`, `kid`, `user`…), header hay body gửi kèm đều bị bỏ qua; request tới Supabase có bộ lọc `profile_id=eq.<mã trong cookie>` đúng một lần và không chứa mã nào khác. | unit |
| STA-04 | Truy vấn `kid_attempts` chỉ `select` đúng ba cột `game,correct,created_at` (không `answer`, `params`, `error_code`, `template`, `skill`, `time_ms`, `*`), lọc `created_at` từ đầu ngày đầu tiên của cửa sổ (00:00 giờ Nhật), sắp `created_at.desc` và `limit=5000`; chỉ gọi bằng phương thức GET. | unit |
| STA-05 | Handler chỉ gửi GET tới Supabase (`kid_attempts`); không POST, PATCH, DELETE hay request nào tới `kid_reviews` hay `kid_profiles`. Dùng POST/PUT/PATCH/DELETE trên `/api/stats` thì trả 405 và không gọi Supabase. | unit |

### API: tính số liệu

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STA-06 | `days` luôn đúng 14 phần tử, `date` liên tiếp tăng dần, phần tử cuối là hôm nay theo giờ Nhật (đồng hồ giả lập), kể cả khi không có dòng nào; ngày không có dòng có `questions`, `correct`, `points`, `games` bằng 0 và `accuracy` là `null`. | unit |
| STA-07 | Dòng được xếp vào ngày theo giờ Nhật chứ không theo UTC: `2026-03-05T14:59:59Z` vào ngày `2026-03-05`, `2026-03-05T15:00:00Z` vào ngày `2026-03-06`; dòng nằm ngoài cửa sổ (cũ hơn 14 ngày hay ở tương lai) không được cộng vào ngày nào. | unit |
| STA-08 | Mỗi ngày: `questions` là số dòng, `correct` là số dòng đúng, `accuracy` là `round(correct×100/questions)` (ví dụ 2 đúng trong 3 câu thì 67), `games` là số game khác nhau; mọi giá trị là số nguyên, `0 ≤ correct ≤ questions`, `0 ≤ accuracy ≤ 100`. | unit |
| STA-09 | `points` mỗi ngày bằng `correct × 10` (ví dụ 7 câu đúng thì 70, 0 câu đúng thì 0); `totalPoints` bằng tổng `points` của 14 ngày và `totalQuestions` bằng tổng `questions`; `points` mỗi ngày không vượt 10000 (cắt ở 10000 như `scoreOf`) và `totalPoints` không vượt 140000. | unit |
| STA-10 | `streak`: có dòng ở hôm nay, hôm qua và kia thì 3; hôm nay chưa có nhưng hôm qua và kia có thì 2; hôm nay và hôm qua đều chưa có thì 0 dù hôm kia có; có dòng cả 14 ngày thì 14; ngày trống ở giữa làm chuỗi đứt tại đó. | unit |
| STA-11 | (Sửa 12/2026, SAV-14: tám khóa, thêm `battle`.) `byGame` luôn có đủ tám khóa `math`, `memory`, `science`, `daily`, `logic`, `code`, `reading`, `battle` (game chưa chơi là 0) và tổng tám số bằng `totalQuestions`. | unit |
| STA-12 | Khi số dòng đọc được đúng bằng 5000 (đạt giới hạn) thì `truncated` là `true` (số liệu của các ngày cũ nhất có thể thiếu); ít hơn 5000 thì `false`. | unit |

### API: đầu ra và lỗi

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STA-13 | Phản hồi chỉ có các khóa nêu ở trên: không có `answer`, `params`, `skill`, `template`, `error_code`, `time_ms`, `hint_used`, `profile_id`, `id`, tên bé hay `created_at` thô, kể cả khi dòng Supabase trả thừa các trường đó (giả lập); `date` khớp `^\d{4}-\d{2}-\d{2}$`, mọi số là số nguyên không âm. | unit |
| STA-14 | Đầu ra được kiểm định trước khi gửi (schema): dòng Supabase có `game` lạ, `created_at` không phải ngày hợp lệ hay `correct` không phải boolean thì bị bỏ qua, không làm lỗi và không vào số liệu; nếu số liệu đã tính vẫn không qua kiểm định thì trả 502. | unit |
| STA-15 | Khi Supabase trả lỗi (4xx/5xx), `fetch` ném lỗi, hay trả JSON hỏng thì `/api/stats` trả 502 với thông báo chung; thân phản hồi và `console` không chứa nội dung lỗi của Supabase, URL, khóa hay mã hồ sơ. | unit |
| STA-16 | Mọi phản hồi của `/api/stats` (200, 401, 502, 503) có `Cache-Control: no-store`, `Content-Type: application/json`, `X-Content-Type-Options: nosniff`; route khai báo động (`dynamic = 'force-dynamic'`), không bao giờ trả dữ liệu của bé này cho bé khác qua bộ nhớ đệm. | unit |
| STA-17 | Bé A không đọc được dữ liệu bé B: với Supabase giả lập chứa dòng của hai hồ sơ, cookie của A (kể cả khi thêm `?profile_id=<B>`, đổi header, hay sửa phần mã của cookie thành mã B) chỉ cho ra số liệu từ các dòng của A hoặc 401; không có đường nào trả số liệu của B. | unit |

### Trang `/progress` (My Progress, tiếng Anh)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STA-18 | Khi chưa đăng nhập (`GET /api/me` trả 401) thì `/progress` hiện "Please choose your player first." kèm liên kết `<a href="/">` về màn chọn người chơi (cùng cách các trang game), không có `stats-chart`, và không gọi `/api/stats`. Trang HTML dựng sẵn lúc build không chứa dữ liệu của bé. | e2e |
| STA-19 | Khi đã đăng nhập và có dữ liệu thì có heading "My Progress" và `data-testid="stats-chart"` chứa đúng 14 phần tử `data-testid="stats-day-<YYYY-MM-DD>"` theo thứ tự cũ đến mới, khớp `days` của `/api/stats`; mỗi phần tử có chữ ngày (ví dụ "Dec 12", lấy từ chuỗi ngày, không đổi theo múi giờ máy), số câu và điểm. Biểu đồ cột vẽ bằng SVG hoặc HTML/CSS thuần, chiều cao cột theo `points` (ngày 0 điểm vẫn thấy được ngày đó), không canvas, không thư viện. | e2e |
| STA-20 | Biểu đồ có bản chữ thay thế đầy đủ, không chỉ dựa vào màu hay chiều cao: một `<table>` thật có `<caption>`, `<th scope="col">` và `<th scope="row">` cho 14 ngày với các cột ngày, số câu, số đúng, tỉ lệ đúng ("67%", hoặc "–" khi `null`), điểm; hình cột `aria-hidden="true"` (hoặc có một nhãn tên truy cập tóm tắt, không đọc trùng nội dung bảng); mỗi cột có số điểm viết thành chữ. Đọc được bằng trình đọc màn hình theo thứ tự ngày. | e2e |
| STA-21 | `data-testid="stats-streak"` hiện chữ như "Streak: 3 days" ("1 day" khi bằng 1, "0 days" khi 0, có thể thêm 🔥 trang trí `aria-hidden`); `data-testid="stats-total"` hiện tổng điểm dạng chữ như "120 points" cùng nhãn rõ là 14 ngày gần nhất ("Last 14 days"); số lấy từ `streak` và `totalPoints`. | e2e |
| STA-22 | (Sửa 12/2026, SAV-14: thêm "Brain Battle".) Với mỗi game trong tám game có `data-testid="stats-game-<game>"` (`math`, `memory`, `science`, `daily`, `logic`, `code`, `reading`, `battle`) hiện tên game bằng tiếng Anh (như thẻ trên sảnh: "Math Dojo", "Memory Match", "Science Quiz", "Daily Challenge", "Logic Lab", "Code Quest", "STEM Reading", "Brain Battle") và số câu từ `byGame`, kể cả 0. | e2e |
| STA-23 | Khi `totalQuestions` bằng 0 thì có `data-testid="stats-empty"` với lời thân thiện bằng tiếng Anh mời chơi game đầu tiên (ví dụ "No games yet. Play one to start your chart!") kèm liên kết về sảnh `/`; không có chữ trách móc hay "Failed", "Error", "Game over", "Wrong" (CMP-07), và không hiện `stats-chart` rỗng gây hiểu nhầm. Khi có dữ liệu thì không có `stats-empty`. | e2e |
| STA-24 | Khi `/api/stats` trả lỗi (502, 503, mất mạng, JSON sai dạng) thì trang hiện thông báo thân thiện có `role="alert"` ("Cannot load your progress right now. Try again soon.") kèm nút hay liên kết "Try again"/về sảnh; không trang trắng, không lỗi console, không lộ chi tiết kỹ thuật. Trả 401 thì như STA-18. | e2e |
| STA-25 | Trang có nhân vật `Companion` (đã có, CMP-xx): `data-testid="companion"` đúng một cái, nhân vật cố định (Aquo) với biểu cảm `cheer` khi có dữ liệu và `happy` khi trống, và `companion-line` là một câu cổ vũ tiếng Anh do `pickLine` chọn từ danh sách tĩnh sẵn có (không câu mới lấy từ dữ liệu của bé); thông tin (điểm, chuỗi) vẫn có đủ dưới dạng chữ (CMP-04); không `role="status"` thêm (CMP-08). | e2e |
| STA-26 | Trang dùng được trên điện thoại 360 px không cuộn ngang (`scrollWidth` ≤ `clientWidth`, bảng ngày cuộn trong vùng của nó hay xếp lại vừa màn); liên kết và nút cao rộng ít nhất 44 px; có liên kết "Back"/về sảnh; không lỗi axe mức serious/critical trên desktop và điện thoại, chữ và cột đạt tương phản AA; khi `prefers-reduced-motion: reduce` thì không có hoạt ảnh. | e2e |
| STA-27 | (Sửa 12/2026, xem ICO-12: thêm `GET /api/companion-icons` do nhân vật Aquo tải danh sách icon.) Khi mở `/progress` đã đăng nhập, request ra ngoài chỉ có `GET /api/me`, `GET /api/stats` và `GET /api/companion-icons` (không query string, không body); không request nào tới host ngoài Kids Lab, không POST nào, không ghi `localStorage` hay cookie mới; không liên kết ra trang ngoài. | e2e |
| STA-28 | Khi đổi bé (đăng xuất rồi vào bé khác) và mở lại `/progress` thì trang hiện số liệu của bé mới; không còn chữ nào của bé trước (không dựa vào dữ liệu lưu trên máy hay bộ nhớ đệm của trình duyệt). | e2e |

### Sảnh và trang bố mẹ

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STA-29 | Khi đã đăng nhập, sảnh có liên kết `<a href="/progress">` (không dùng `next/link`, theo ghi chú trong CLAUDE.md) có tên truy cập chứa "My Progress", bấm được bằng bàn phím và tới `/progress`; sảnh vẫn không có "Coming soon" và không có liên kết ra trang ngoài. | e2e |
| STA-30 | Trang `/parents` (tiếng Việt) thêm vào mục "Ghi những gì" rằng biểu đồ tiến bộ theo ngày (số câu, tỉ lệ đúng, điểm, chuỗi ngày chơi) được tính từ chính các kết quả đã ghi, không ghi thêm dữ liệu nào, và bố mẹ xem biểu đồ của từng bé ở trang quản lý sau khi đăng nhập; các dòng cũ giữ nguyên (HUB-02, HUB-05, HUB-09, HUB-12, HUB-14 vẫn qua). | e2e |

### Khu bố mẹ (`/admin`, tiếng Việt)

Dùng chung phiên và cách xác thực của `/admin` (PRF-11): cookie `kl_admin` ký HMAC, `Path=/admin`. Biểu đồ của từng bé nằm ở
`GET /admin?kid=<mã hồ sơ>` (cùng route `/admin`, không route mới, không cookie mới).

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STA-31 | Khi `GET /admin?kid=<uuid>` không có cookie `kl_admin` hợp lệ (thiếu, sai chữ ký, hết hạn) thì trả trang đăng nhập (401) như `GET /admin`, không gọi Supabase để đọc `kid_attempts` và không lộ dữ liệu; thiếu `ADMIN_PASSWORD` thì 503 như PRF-11. Cookie `kl_kid` không thay được `kl_admin`. | unit |
| STA-32 | (Sửa 12/2026, xem SKL-04, SKL-07: trang có thêm khối kỹ năng và đường dẫn "← Hồ sơ các bé" thay cho liên kết "Quay lại".) Khi đã đăng nhập admin và `kid` là UUID của hồ sơ có thật thì trả 200 trang HTML tiếng Việt có tên bé (đã escape), biểu đồ cột 14 ngày và một `<table>` chữ (ngày, số câu, số đúng, tỉ lệ đúng, điểm, số game), chuỗi ngày chơi, tổng điểm 14 ngày và số câu theo từng game; số liệu tính cùng cách với `/api/stats` (STA-06..12). Có các `data-testid` `stats-chart`, `stats-day-<YYYY-MM-DD>`, `stats-streak`, `stats-total`, `stats-game-<game>`, `stats-empty` (khi chưa có kết quả, lời tiếng Việt thân thiện) và liên kết "Quay lại" về `/admin`. | unit |
| STA-33 | `kid` không phải UUID (rỗng, ký tự lạ, `../`, `' or 1=1`, quá dài, nhiều giá trị `kid`) thì trả 400 trang "Hồ sơ không hợp lệ" và không gọi Supabase; `kid` là UUID hợp lệ nhưng không có hồ sơ thì trả 404, không lộ gì khác. Mã được đưa vào truy vấn dưới dạng đã kiểm UUID và chữ thường (như `id.toLowerCase()` của PRF-13). | unit |
| STA-34 | (Sửa 12/2026, AUD-08: `/admin` thêm một truy vấn GET `kid_access` cho nhật ký truy cập.) (Sửa 12/2026, MAP-15: thêm một truy vấn GET `kid_progress` cho dòng bản đồ.) (Sửa 12/2026, SAV-16: thêm hai truy vấn GET cho Brain Battle: `kid_battles` và `kid_attempts` lọc `game=eq.battle`.) (Sửa 12/2026, xem SKL-03: có thêm một truy vấn GET `kid_attempts` cho biểu đồ kỹ năng; truy vấn thống kê 14 ngày giữ nguyên.) Truy vấn của admin chỉ GET: `kid_profiles` chỉ lấy `id,display_name` của đúng hồ sơ đó, `kid_attempts` giống STA-04 (ba cột, `limit=5000`, lọc `profile_id` theo mã đã kiểm); không ghi, đổi hay xóa gì. Supabase lỗi thì trả 502 trang thông báo chung (như `upstream()` của admin), không lộ nội dung lỗi. | unit |
| STA-35 | Trang biểu đồ admin dựng ở máy chủ, không JavaScript, không thư viện, không tài nguyên ngoài; cột vẽ bằng HTML/CSS (kiểu inline đã được CSP cho phép) hoặc SVG inline với giá trị số nguyên do máy chủ tính; mọi chuỗi từ dữ liệu được escape; vẫn đủ header `ADMIN_HEADERS` (`Cache-Control: no-store`, `noindex`, CSP `default-src 'none'` không nới thêm, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`); biểu đồ có bản chữ thay thế như STA-20 (bảng thật, không chỉ dựa vào màu). | unit |
| STA-36 | (Sửa 12/2026, GGL-17: thêm một form đặt lại mã PIN bố mẹ; LVL-03: mỗi hồ sơ thêm một form sửa tên, lớp, level.) Trang danh sách `/admin` có thêm với mỗi bé một liên kết GET "Xem tiến bộ" tới `/admin?kid=<mã hồ sơ>` (mã đã escape); không thêm form, thao tác hay nút ghi mới; các thao tác tạo hồ sơ, đổi PIN, xóa hồ sơ (PRF-12, PRF-13) hoạt động y như cũ. | unit |

### Bảo mật và không lộ dữ liệu

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STA-37 | (Sửa 12/2026, LVL-01: thêm migration 0019.) (Sửa 12/2026, AUD-05: thêm migration 0018.) (Sửa 12/2026, DAU-11: thêm migration 0017.) (Sửa 12/2026, ICO-13: thêm migration 0016.) (Sửa 12/2026, GGL-24: thêm migration 0015.) (Sửa 12/2026, GGL-19: thêm migration 0014.) (Sửa 12/2026, MAP-11: thêm migration 0013.) (Sửa 12/2026, BTL-28: thêm migration 0012.) (Sửa 12/2026, SAV-01: thêm migration 0011.) (Sửa 12/2026, MHA-11: thêm migration 0010.) (Sửa 12/2026, xem ICO-01: thêm `0008_companion_icons.sql` cho icon nhân vật; các migration 0001..0007 không đổi.) Không có thay đổi hạ tầng: `package.json`, `package-lock.json`, `next.config.*`, `wrangler.jsonc`, `supabase/migrations/`, `.env.example` và `app/api/attempts`, `app/api/reviews`, `app/api/session` không đổi so với trước PR; không biến môi trường, cookie hay khóa `localStorage` mới; `lib/game/` không dùng cho việc đọc Supabase. Header bảo mật (HDR-xx) vẫn qua. | unit |
| STA-38 | Mã nguồn của `lib/server/stats.*` có `import 'server-only'`, dùng `supabaseConfig`/`sbJson` hiện có, không `select=*`, không ghép mã hồ sơ chưa kiểm UUID vào đường dẫn truy vấn; `components/Progress.*` và `app/progress` không import từ `lib/server/` (SEC-07), không dùng `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `document.write`, không `process.env` ngoài `NEXT_PUBLIC_*`. | unit |
| STA-39 | Không có IP, User-Agent, header request, tên bé hay mã hồ sơ trong phản hồi `/api/stats`, trong `console` của handler, hay trong URL truy cập của trang `/progress`; `/api/stats` không đặt cookie (không có `Set-Cookie`). | unit |
| STA-40 | (Sửa 12/2026, AUD-08: thêm truy vấn `kid_access` cho nhật ký truy cập, không phải cho hai ô này.) (Sửa 12/2026, MAP-15: thêm truy vấn `kid_progress` cho dòng bản đồ, không phải cho hai ô này.) (Sửa 12/2026, SAV-16: trang có thêm truy vấn cho khối Brain Battle, không phải cho hai ô này.) (Thêm 12/2026, làm lại giao diện admin.) Trang tiến bộ admin có thêm hai ô số liệu: `data-testid="stats-questions"` ghi tổng số câu 14 ngày (`totalQuestions`) và `data-testid="stats-accuracy"` ghi tỉ lệ đúng 14 ngày = tổng số đúng của 14 ngày chia `totalQuestions`, làm tròn, kèm "%". Hai ô không có khi bé chưa có kết quả (`stats-empty`). Cột của hôm nay (cột cuối) tô màu khác và có dòng chữ chú thích nhắc "hôm nay", không chỉ dựa vào màu. Mỗi ô số liệu có nhãn và số cách nhau bằng khoảng trắng để trình đọc màn hình đọc rõ. Không thêm truy vấn. | unit |

## Bảo mật và dữ liệu cá nhân

- **Dữ liệu đọc:** chỉ ba cột `game`, `correct`, `created_at` của `kid_attempts` thuộc một hồ sơ, tối đa 5000 dòng của 14 ngày gần
  nhất; trên trang admin còn `display_name` của đúng hồ sơ đó. Kết quả trả ra là số nguyên và chuỗi ngày cố định (tổng hợp
  theo ngày), không có dòng thô, `answer`, `params` hay mã lỗi (STA-04, STA-13).
- **Dữ liệu ghi:** không có. Không bảng, cột, migration, cookie, biến môi trường hay khóa `localStorage` mới (STA-05, STA-37).
  Mục "Ghi những gì" ở `/parents` chỉ được thêm lời giải thích (STA-30).
- **Ai xem:** bé chỉ thấy số liệu của chính mình (mã hồ sơ lấy từ cookie `kl_kid` đã ký, không nhận từ URL/body; STA-03,
  STA-17). Bố mẹ xem biểu đồ từng bé sau khi đăng nhập admin bằng `ADMIN_PASSWORD` (cookie `kl_admin`, STA-31). Không ai khác.
- **Khóa dùng ở đâu:** `SUPABASE_SECRET_KEY` chỉ dùng trong `lib/server/` qua `sbJson` (RLS bật, chỉ `service_role`; PRG-10); không
  xuống trình duyệt, không trong component hay `NEXT_PUBLIC_*`. `SESSION_SECRET` và `ADMIN_PASSWORD` giữ nguyên cách dùng
  hiện có.
- **Chống IDOR:** bé chỉ truy vấn theo mã trong cookie ký; trên admin, `kid` được kiểm UUID rồi đưa vào bộ lọc đã tham số hóa
  theo cách `lib/server` hiện có (STA-33); mọi nội dung hiển thị được escape (React tự thoát chuỗi; HTML admin dùng `esc`).
- **Không bộ nhớ đệm chéo người dùng:** `Cache-Control: no-store` trên `/api/stats` và trang admin (STA-16, STA-35); trang
  `/progress` tĩnh không chứa dữ liệu của bé, dữ liệu chỉ vào sau khi có cookie.
- **Không lộ lỗi:** Supabase lỗi chỉ trả 502/503 với thông báo chung; `console` chỉ ghi mã trạng thái như `sbJson` hiện có
  (STA-15).
- **Giới hạn tải:** đọc tối đa 5000 dòng mỗi lần gọi (STA-04); `truncated` báo khi bị cắt (STA-12).

## Quyết định đã chốt

- Mỗi cột của biểu đồ có `data-testid="stats-bar-<YYYY-MM-DD>"`, chiều cao tăng theo điểm của ngày, `aria-hidden="true"` (bảng chữ thay thế mang thông tin). Trang `/progress` gọi `fetch("/api/stats", { cache: "no-store" })`. Nếu Supabase trả không phải mảng thì API trả 502.

- Cửa sổ 14 ngày tính theo giờ Nhật, gồm hôm nay; ngày trống vẫn có mặt với số 0 để biểu đồ liên tục. `accuracy` là `null`
  ngày không có câu (bảng hiện "–").
- Điểm trong thống kê là `correct × 10` cộng dồn mọi dòng trong ngày, nên khác điểm một bộ trên màn chúc mừng (CMP-13) nhưng
  cùng hệ số 10. "Tổng điểm" là tổng của 14 ngày (không phải mọi thời gian) vì chỉ đọc 14 ngày; nhãn trên trang ghi rõ
  "Last 14 days".
- Streak tính trong cửa sổ nên tối đa 14, và chưa đứt nếu hôm nay chưa chơi nhưng hôm qua có chơi (giống HUB-08). Streak này tính
  từ máy chủ nên khác chuỗi Daily lưu trên máy (DLY-10); không đồng bộ hai chuỗi.
- "Số game đã chơi" là số game khác nhau trong ngày. Nhân vật của trang là Aquo (`cheer` khi có dữ liệu, `happy` khi trống).
- Route bé là `GET /api/stats` không phân trang, không tham số; admin dùng `GET /admin?kid=<uuid>` trên route `/admin` hiện có
  (cookie `kl_admin` có `Path=/admin` nên route khác dưới `/admin/...` vẫn nhận cookie, nhưng chọn query để không thêm route và
  giữ test CSRF/đăng nhập hiện có).
- Dòng Supabase có `game` lạ hay `created_at` hỏng bị bỏ qua thay vì làm lỗi cả phản hồi (STA-14).
- Không giới hạn theo IP cho `/api/stats` (như `/api/reviews`); chống lạm dụng nhờ giới hạn 5000 dòng và `no-store`.
- Biểu đồ không cần dữ liệu `localStorage`; kỷ lục (CMP-15) không hiện trên trang này.

## Câu hỏi còn mở

- Nếu sau này một bé có hơn 5000 dòng trong 14 ngày (khó với mức dùng của gia đình), có cần gom ở phía Supabase (view/RPC, cần
  migration) thay vì cắt và đặt `truncated` không? Hiện chốt: chấp nhận cắt, báo bằng `truncated`.
- Trang `/progress` có nên hiện chú thích "some days may be missing" khi `truncated` là `true` không? Hiện chốt: tùy
  implementer, test chỉ yêu cầu API trả đúng cờ (STA-12).
