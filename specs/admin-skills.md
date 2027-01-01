# Spec: Admin dễ dùng hơn và biểu đồ kỹ năng đa giác của từng bé

- **Mã tiền tố:** `SKL`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/skills.ts` (hàm thuần `computeSkills`), `lib/server/admin.ts` (giao diện, trang tiến bộ),
  `lib/server/stats.ts` (không đổi), [progress-stats.md](progress-stats.md) (trang tiến bộ hiện có), [profiles.md](profiles.md) (PRF-11..13)

## Mục tiêu

Bố mẹ muốn (1) trang `/admin` gọn, dễ nhìn, dễ bấm trên điện thoại, ít bấm nhầm; (2) biết **bé mạnh ở kỹ năng nào, yếu ở đâu**
bằng một biểu đồ đa giác (radar) cho 8 kỹ năng: Toán, Trí nhớ, Khoa học, Suy luận, Lập trình, Đọc hiểu, Tiếng Anh, Tiếng Việt. Biểu đồ nằm ở trang
"Xem tiến bộ" của từng bé (`/admin?kid=<mã>`), dựng ở máy chủ, không JavaScript.

## Ngoài phạm vi

- Bé tự xem biểu đồ này ở `/progress` (chỉ bố mẹ xem ở `/admin`).
- Chẩn đoán lỗi theo từng dạng bài (`error_code`), so sánh giữa các bé, xuất file, lịch sử dài hơn 30 ngày.
- Đổi cách chấm, dữ liệu lưu, bảng Supabase, biến môi trường hay thư viện.
- Đổi tên các thao tác của PRF-11..13 (tạo hồ sơ, đổi PIN, xóa hồ sơ): chỉ đổi cách trình bày.

## Quy ước

- (Sửa 1/2027) Tám kỹ năng, theo thứ tự trên biểu đồ (bắt đầu từ đỉnh, theo chiều kim đồng hồ): `math` Toán, `memory` Trí nhớ, `science` Khoa học,
  `logic` Suy luận, `code` Lập trình, `reading` Đọc hiểu, `english` Tiếng Anh, `vietnamese` Tiếng Việt. Câu Brain Battle tính theo môn
  của câu (SKL-11), Quái Vật Tiếng Việt (`spelling`) tính vào `vietnamese`. `daily` (Daily Challenge) trộn nhiều kỹ năng nên không có trục riêng.
- Cửa sổ 30 ngày gần nhất theo giờ Nhật (như `windowDates` của thống kê, nhưng 30 ngày).
- Một kỹ năng đủ dữ liệu khi có ít nhất `MIN_SKILL_QUESTIONS` = 5 câu trong cửa sổ; chưa đủ thì không so sánh và không vẽ điểm số.

## Tiêu chí chấp nhận

### Tính điểm kỹ năng (`computeSkills`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SKL-01 | (Sửa 12/2026, MHA-11: tầng 1–5.) `computeSkills(rows, now)` (hàm thuần, `lib/game/skills.ts`) trả `{ axes, strongest, weakest, enough }`. (Sửa 1/2027, SKL-11.) `axes` luôn có đúng 8 phần tử theo thứ tự quy ước, mỗi phần tử `{ game, label, questions, correct, accuracy, topTier, enough }`: `questions` và `correct` đếm trong 30 ngày, `accuracy` là phần trăm đúng làm tròn (null khi chưa đủ dữ liệu), `topTier` là tầng cao nhất (1–5) có ít nhất 3 câu đúng (0 nếu không có), `enough` là `questions >= 5`. Dòng hỏng (game lạ hoặc `daily`, `tier` không phải số nguyên 1–5, `correct` không phải boolean, ngày hỏng, ngoài cửa sổ) bị bỏ qua. | unit |
| SKL-02 | `strongest` là `game` của kỹ năng đủ dữ liệu có `accuracy` cao nhất (bằng nhau thì kỹ năng có nhiều câu hơn, vẫn bằng thì đứng trước theo thứ tự quy ước); null nếu không kỹ năng nào đủ dữ liệu. `weakest` là kỹ năng đủ dữ liệu có `accuracy` thấp nhất (phá hòa y như trên), chỉ khi có ít nhất 2 kỹ năng đủ dữ liệu và `accuracy` thấp hơn `strongest`; ngược lại null. `enough` là số kỹ năng đủ dữ liệu. | unit |
| SKL-11 | Câu Brain Battle (`game = battle`) tính vào kỹ năng theo `template`: `battle.math` → Toán, `battle.science` → Khoa học, `battle.english` → Tiếng Anh, `battle.vietnamese` → Tiếng Việt (trận Mix cũng theo môn từng câu); `template` khác thì bỏ qua. Chưa trả lời (`pick` = -1): hết giờ thì tính là sai, bị K.O. trước đó thì không tính. Hết giờ nghĩa là `time_ms` đúng bằng giới hạn của câu, mà mọi giới hạn đều từ 15000 và chia hết cho 5000 (15, 20, 25, 30, 35 giây); giá trị khác là K.O. | unit |
| SKL-12 | Câu Quái Vật Tiếng Việt (`game = spelling`) tính vào Tiếng Việt. Câu Brain Battle và Quái Vật không tính vào `topTier` (mức của trận không cùng thang với tầng của các trò khác, Quái Vật không có tầng). | unit |

### Truy vấn

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SKL-03 | (Sửa 12/2026, SAV-16: khối Brain Battle đọc thêm `kid_battles` và `kid_attempts` lọc `game=eq.battle`; biểu đồ kỹ năng vẫn đúng một truy vấn.) Trang `GET /admin?kid=<uuid>` (đã đăng nhập admin, hồ sơ có thật) đọc thêm đúng một truy vấn GET tới `kid_attempts` cho biểu đồ kỹ năng: (Sửa 1/2027, SKL-11) `select=game,tier,correct,created_at,template,time_ms,pick:params->>pick` (không `select=*`), lọc `profile_id=eq.<mã đã kiểm UUID, chữ thường>` và `created_at=gte.<00:00 giờ Nhật của ngày đầu cửa sổ 30 ngày, ISO UTC>`, `order=created_at.desc`, `limit=5000`. Không ghi, đổi hay xóa gì. Supabase lỗi thì 502 trang thông báo chung như trước, không lộ nội dung lỗi. | unit |

### Trang tiến bộ của bé

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SKL-04 | Trang tiến bộ có thêm khối "Kỹ năng của bé (30 ngày gần nhất)" (`data-testid="skills"`) với: biểu đồ đa giác SVG inline (`data-testid="skills-radar"`, `role="img"` kèm `aria-label` tiếng Việt nêu điểm từng kỹ năng đủ dữ liệu), (Sửa 1/2027) 8 trục có nhãn chữ, 4 vòng lưới 25/50/75/100%, đa giác điểm số (`data-testid="skills-shape"`) có 8 đỉnh, mọi tọa độ là số nguyên do máy chủ tính (đỉnh của kỹ năng chưa đủ dữ liệu nằm đúng ở tâm, ghi chú "chưa đủ dữ liệu" ở nhãn); và một `<table>` chữ (`data-testid="skills-table"`, có `<caption>`, `scope`) gồm Kỹ năng, Số câu, Số đúng, Tỉ lệ đúng ("–" nếu chưa đủ), Tầng cao nhất ("–" nếu 0). Khối xuất hiện cả khi 14 ngày gần nhất chưa có kết quả (khi đó vẫn đọc dữ liệu 30 ngày). | unit |
| SKL-05 | Dưới biểu đồ có lời nhận xét bằng tiếng Việt thân thiện: `data-testid="skills-strongest"` ghi "Mạnh nhất: <kỹ năng> (<n>%)" khi `strongest` khác null; `data-testid="skills-weakest"` ghi "Nên luyện thêm: <kỹ năng> (<n>%)" khi `weakest` khác null; không có kỹ năng nào đủ dữ liệu thì `data-testid="skills-empty"` ghi rõ cần ít nhất 5 câu mỗi kỹ năng trong 30 ngày (không dùng chữ "lỗi", "thất bại"). Với kỹ năng chưa đủ dữ liệu, bảng ghi "Chưa đủ dữ liệu" thay cho tỉ lệ. | unit |
| SKL-06 | Mọi chuỗi từ dữ liệu được escape; trang không có `<script>`, không tài nguyên ngoài, không `<img>`; header giữ nguyên `ADMIN_HEADERS` (CSP không đổi); không thêm cookie, `localStorage` hay biến môi trường. Không có tên bé hay mã hồ sơ trong `console` của handler. | unit |

### Giao diện admin

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SKL-07 | Mọi trang admin đã đăng nhập có thanh điều hướng `<nav aria-label="Quản lý">` với liên kết "Hồ sơ các bé" (`/admin`) và "Icon nhân vật" (`/admin?view=icons`); mục của trang đang xem có `aria-current="page"`. Trang tiến bộ của bé có thêm đường dẫn "← Hồ sơ các bé". Trang có `<main>` và một `<h1>` duy nhất; liên kết "Bỏ qua điều hướng" (`<a href="#main">`) đứng đầu. | unit |
| SKL-08 | (Sửa 12/2026, LVL-03: thẻ có thêm `<details>` "Sửa tên, lớp, level…" riêng.) Danh sách hồ sơ trình bày mỗi bé thành một thẻ (`<article>`) có tên, lớp, màu (chấm màu kèm chữ tên màu, không chỉ dựa vào màu), trạng thái PIN và ba thao tác: "Xem tiến bộ", "Đổi PIN", xóa. Thao tác xóa nằm trong `<details>` có `<summary>` "Xóa hồ sơ…" và lời cảnh báo "xóa luôn mọi kết quả học"; nút "Xóa hồ sơ và kết quả" (`action=delete`) chỉ nằm trong `<details>` đó (không bấm nhầm một lần). Mọi form, tên trường (`action`, `id`, `pin`, `name`, `grade`, `color`) và giá trị `action` của PRF-11..13 giữ nguyên. | unit |
| SKL-09 | CSS (nhúng, không tệp ngoài) bảo đảm: nút và ô nhập cao ít nhất 44 px; viền hiện rõ khi tiêu điểm bàn phím (`:focus-visible`); chữ tương phản đủ (chữ chính tối trên nền sáng, nút chữ trắng trên nền xanh đậm/đỏ đậm có tỉ lệ tương phản từ 4.5:1); bố cục co giãn trên màn hẹp (`@media` cho ≤ 600 px, bảng trở thành thẻ hoặc cuộn ngang trong khung, không tràn trang); tôn trọng `prefers-reduced-motion`. Mọi ô nhập có `<label>` đi kèm; biểu mẫu tạo hồ sơ có chú thích định dạng (ví dụ "PIN 4–6 chữ số"). | unit |
| SKL-10 | Các thông báo sau thao tác (`bad`, `upstream`, đăng nhập sai) dùng khung thông báo `role="alert"` có tiêu đề, nội dung dễ hiểu và nút/liên kết quay lại trang đúng (hồ sơ hoặc icon). Không thay đổi mã trạng thái HTTP hay header của bất kỳ phản hồi nào. | unit |

## Bảo mật và dữ liệu cá nhân

- Chỉ đọc (GET) thêm một truy vấn `kid_attempts` của đúng bé đang xem, sau khi đã kiểm phiên admin và UUID (STA-31, STA-33).
- Biểu đồ không dùng IP, User-Agent hay thông tin trình duyệt (nhật ký truy cập là khối riêng, xem AUD); biểu đồ chỉ gồm số câu, số đúng, tầng.
- HTML dựng ở máy chủ, escape mọi chuỗi từ dữ liệu; không script, CSP giữ `default-src 'none'`.
