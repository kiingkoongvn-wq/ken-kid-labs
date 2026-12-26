# Spec: Ghi kết quả và lịch ôn ngắt quãng

- **Mã tiền tố:** `PRG`
- **Trạng thái:** đã duyệt (giai đoạn 1); PRG-02 sửa và PRG-11..13 thêm ở giai đoạn 2; PRG-02, PRG-11, PRG-12 sửa và
  PRG-14, PRG-15 thêm ở giai đoạn 3a (nháp); PRG-02, PRG-11, PRG-12 sửa và PRG-16, PRG-17 thêm ở giai đoạn 3b (nháp); PRG-02, PRG-11, PRG-12 sửa và PRG-18, PRG-19 thêm ở giai đoạn 3c (nháp)
- **File liên quan:** `lib/server/progress.ts`, `lib/game/schedule.ts`, `lib/game/queue.ts`, `app/api/attempts`,
  `app/api/reviews`, `supabase/migrations/`

## Mục tiêu

Mỗi bài bé làm được ghi vào Supabase theo hồ sơ, để biết bé hay sai dạng nào, sai kiểu gì, và tự xếp lịch luyện lại
những dạng còn yếu (1 → 3 → 7 → 14 → 30 ngày).

## Ngoài phạm vi

- Biểu đồ và trang phân tích cho phụ huynh (giai đoạn 2).
- Lịch ôn ngắt quãng cho Memory Match, Science Quiz, Daily Challenge, Logic Lab, Code Quest và STEM Reading: kết quả `memory`,
  `science`, `daily`, `logic`, `code`, `reading` chỉ được lưu, không tạo hay sửa `kid_reviews` (PRG-11). Đưa câu khoa học sai quay lại theo lịch ôn chưa làm.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| PRG-01 | Khi gửi `POST /api/attempts` có phiên bé với 1–20 kết quả hợp lệ thì Supabase nhận các dòng `kid_attempts` mang `profile_id` lấy từ cookie (bỏ qua `profile_id` nếu body có gửi) và API trả 200. | unit |
| PRG-02 | (Sửa 12/2026, SAV-13: thêm `game` `battle`; SAV-10: body có thể kèm `ids`.) (Sửa 12/2026, MHA-11: `tier` 1–5.) (Sửa ở giai đoạn Expert, xem EXP-28: `tier` là 1–4, không phải 1–3.) Mỗi kết quả phải đúng định dạng: `game` là `math`, `memory`, `science`, `daily`, `logic`, `code` hoặc `reading` (sửa ở giai đoạn 3c; giai đoạn 3b là sáu giá trị không có `reading`; giai đoạn 3a là `math`, `memory`, `science` hoặc `daily`, giai đoạn 2 là `math` hoặc `memory`, giai đoạn 1 chỉ `math`), `skill` và `template` khớp `^[a-z0-9_.]{1,40}$`, `tier` 1–3, `answer` tối đa 40 ký tự, `correct` boolean, `error_code` khớp `^[a-z_]{1,40}$` hoặc null, `step` 1–2 hoặc null, `time_ms` 0–3600000, `params` là object số nguyên tối đa 8 khóa. Sai một kết quả hoặc quá 20 kết quả thì trả 400 và không ghi gì. | unit |
| PRG-03 | Không có phiên bé thì `POST /api/attempts` và `GET /api/reviews` trả 401 và không gọi Supabase. | unit |
| PRG-04 | (Sửa 12/2026, AUD-01: nhật ký truy cập ở bảng riêng `kid_access`.) Dòng kết quả ghi vào Supabase không chứa IP, User-Agent hay header nào của request. Trong `lib/server/` chỉ `access-log.ts` đọc `CF-Connecting-IP`. | unit |
| PRG-05 | Lịch ôn: trả lời đúng thì mức ôn tăng 1 (tối đa 5) và ngày ôn tiếp theo cách 1, 3, 7, 14, 30 ngày theo mức; sai thì về mức 1, ôn lại ngày mai; dạng ở mức 4 trở lên là "thuộc". Ngày tính theo giờ Nhật. | unit |
| PRG-06 | Sau khi ghi kết quả, `kid_reviews` được cập nhật (upsert theo `profile_id` + `skill`) theo PRG-05, áp lần lượt từng kết quả trong lô, và chỉ cho hồ sơ trong cookie. Trả lời đúng khi dạng chưa tới ngày ôn (`due_on` sau hôm nay) thì giữ nguyên mức và ngày ôn, để làm nhiều bài cùng dạng trong một ngày không nhảy mức; trả lời sai thì luôn về mức 1. | unit |
| PRG-07 | `GET /api/reviews` trả các dạng đến hạn ôn (ngày ôn ≤ hôm nay giờ Nhật) của đúng hồ sơ trong cookie, tối đa 50 dòng. | unit |
| PRG-08 | (Sửa 12/2026, SAV-10: hàng đợi gắn mã cho từng kết quả.) Trình duyệt giữ kết quả chưa gửi trong hàng đợi `localStorage`; gửi theo lô tối đa 20; gửi lỗi thì giữ lại để gửi sau; hàng đợi giữ tối đa 200 kết quả mới nhất. | unit |
| PRG-09 | Supabase lỗi hoặc không gọi được thì API trả 502 với thông báo chung, không lộ nội dung lỗi của Supabase. | unit |
| PRG-10 | (Sửa 12/2026, AUD-05: thêm `kid_access`, bảng duy nhất có cột `ip`, cũng xóa theo hồ sơ.) (Sửa 12/2026, SAV-01: ràng buộc `game` bản cuối ở `0011`, có `battle`; thêm hai bảng xóa theo hồ sơ.) (Sửa 12/2026, MHA-11: bản cuối nay là `0010`, 1–5.) (Sửa ở giai đoạn Expert, xem EXP-26, EXP-27: ràng buộc `tier` bản cuối ở `0007` là `between 1 and 4`, `0001` vẫn `between 1 and 3`.) `supabase/migrations/` tạo 3 bảng `kid_profiles`, `kid_attempts`, `kid_reviews` bật RLS, không có policy, thu hồi mọi quyền của `anon`, `authenticated`; có ràng buộc độ dài khớp PRG-02 và PRF-12; khóa ngoại tới `kid_profiles` có `on delete cascade`. | unit |
| PRG-11 | Khi lô kết quả có `game` khác `math` (`memory`, `science`, `daily`, `logic`, `code`, `reading`) thì các dòng đó được ghi vào `kid_attempts` nhưng không tạo hay sửa dòng `kid_reviews` nào: lô chỉ có `memory`, `science`, `daily`, `logic`, `code` hoặc `reading` thì không có request nào tới `kid_reviews`; lô trộn `math` với các game khác thì chỉ các `skill` của kết quả `math` được đọc và upsert vào `kid_reviews`. (Sửa ở giai đoạn 3c: thêm `reading`; 3b: thêm `logic`, `code`.) | unit |
| PRG-12 | (Sửa 12/2026, SAV-13: `battle` cũng hợp lệ.) Khi gửi kết quả có `game` ngoài `math`, `memory`, `science`, `daily`, `logic`, `code`, `reading` (ví dụ `quiz`, `Reading`, `read`, `puzzle`, rỗng) thì API trả 400 và không gọi Supabase; kết quả `reading` hợp lệ thì được ghi như PRG-01. (Sửa ở giai đoạn 3c; 3b: `logic` và `code`.) | unit |
| PRG-13 | `supabase/migrations/0003_memory_game.sql` thay ràng buộc kiểm `kid_attempts.game` thành chỉ cho `('math', 'memory')`; file không tắt RLS, không tạo policy, không `grant` cho `anon` hay `authenticated`, và không đổi bảng nào khác. Không sửa file này ở giai đoạn 3a. | unit |
| PRG-14 | `supabase/migrations/0004_science_daily.sql` bỏ ràng buộc `kid_attempts_game_check` và tạo lại cho `kid_attempts.game` chỉ cho `('math', 'memory', 'science', 'daily')`; file không tắt RLS, không tạo policy, không `grant` cho `anon` hay `authenticated`, không đổi bảng nào khác và không đổi cột nào. | unit |
| PRG-15 | Kết quả mẫu của Science Quiz (`params` `{ q, pick, ok }`) và của Daily Challenge (`{ n }`, `{ n, q, pick }`, `{ n, kind }`, `answer` tối đa 12 ký tự) đều qua kiểm định PRG-02: khóa `params` khớp `^[a-z]{1,10}$`, giá trị nguyên trong khoảng −10000..10000, tối đa 8 khóa; không cần nới giới hạn nào. | unit |
| PRG-16 | `supabase/migrations/0005_logic_code.sql` bỏ ràng buộc `kid_attempts_game_check` và tạo lại cho `kid_attempts.game` chỉ cho `('math', 'memory', 'science', 'daily', 'logic', 'code')`; file không tắt RLS, không tạo policy, không `grant` cho `anon` hay `authenticated`, không đổi bảng nào khác và không đổi cột nào; không sửa `0001`..`0004`. | unit |
| PRG-17 | (Sửa ở giai đoạn Expert, xem EXP-14, EXP-19: thêm `template` `logic.t4`, `code.t4`, `skill` `code.expert`, `tier` 4.) Kết quả mẫu của Logic Lab (`params` `{ s, checks, hint }`, `answer` là số lần kiểm dạng chuỗi, `skill` `logic.deduction`, `template` `logic.t1`..`logic.t3`) và của Code Quest (`params` `{ x, y, n }`, `answer` dạng `"x,y"`, `skill` `code.basic`, `code.loop`, `code.cond`, `template` `code.t1`..`code.t3`) đều qua kiểm định PRG-02: khóa `params` khớp `^[a-z]{1,10}$`, giá trị nguyên trong −10000..10000, tối đa 8 khóa, `answer` tối đa 40 ký tự; không cần nới giới hạn nào. | unit |
| PRG-18 | `supabase/migrations/0006_reading.sql` bỏ ràng buộc `kid_attempts_game_check` và tạo lại cho `kid_attempts.game` chỉ cho `('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading')`; file không tắt RLS, không tạo policy, không `grant` cho `anon` hay `authenticated`, không đổi bảng nào khác và không đổi cột nào; không sửa `0001`..`0005`. | unit |
| PRG-19 | (Sửa ở giai đoạn Expert, xem EXP-25: `tier` 1, 2 hoặc 3.) Kết quả mẫu của STEM Reading (`params` `{ p, q, pick, ok }`, `answer` là chỉ số lựa chọn dạng chuỗi, `skill` `reading.space`, `reading.technology`, `reading.body`, `reading.environment`, `reading.math_logic`, `template` `reading.detail`, `reading.vocabulary`, `reading.inference`, `reading.reasoning`, `tier` 1 hoặc 2) đều qua kiểm định PRG-02: `skill` và `template` khớp `^[a-z0-9_.]{1,40}$`, khóa `params` khớp `^[a-z]{1,10}$`, giá trị nguyên trong −10000..10000, tối đa 8 khóa; không cần nới giới hạn nào. | unit |

## Bảo mật và dữ liệu cá nhân

Chỉ lưu kết quả học tập theo mã hồ sơ. Không IP, không User-Agent trong kết quả (nhật ký truy cập ở bảng riêng, xem `nhat-ky-truy-cap.md`). Phụ huynh xóa hồ sơ thì mọi kết quả bị xóa.

Giai đoạn 3c: kết quả STEM Reading (`reading`) đi cùng đường, cùng bảng, cùng kiểm định; migration 0006 chỉ nới ràng buộc
`game` (PRG-18), không thêm cột, khóa, dữ liệu cá nhân hay quyền. `answer` là chỉ số lựa chọn bé chọn; `params` chỉ có số
(PRG-19). Mức đã mở, sao và danh sách đoạn đã đọc nằm trên máy, không vào bảng nào.

Giai đoạn 3b: kết quả Logic Lab (`logic`) và Code Quest (`code`) đi cùng đường, cùng bảng, cùng kiểm định; migration 0005
chỉ nới ràng buộc `game` (PRG-16), không thêm cột, khóa, dữ liệu cá nhân hay quyền. `answer` của `logic` là số lần kiểm,
của `code` là tọa độ ô bé chọn; `params` chỉ có số (PRG-17). Tầng đã mở và sao nằm trên máy, không vào bảng nào.

Giai đoạn 3a: kết quả Science Quiz (`science`) và Daily Challenge (`daily`) đi cùng đường, cùng bảng, cùng kiểm định
như `memory`; migration 0004 chỉ nới ràng buộc `game`, không thêm cột, khóa, dữ liệu cá nhân hay quyền (PRG-14). `answer`
của hai game này chỉ là chỉ số lựa chọn hay số nguyên bé nhập; `params` chỉ có số thứ tự, vị trí câu, lựa chọn, loại dãy
(PRG-15). Chuỗi ngày và tầng nằm trên máy, không vào bảng nào.

Giai đoạn 2: kết quả Memory Match đi cùng đường `/api/attempts`, cùng kiểm định dạng (PRG-02), cùng bảng; không thêm
cột, không thêm khóa, không thêm dữ liệu cá nhân. `answer` của `memory` chỉ là số lượt (MEM-15, MEM-16). Migration
mới chỉ nới ràng buộc `game`, giữ nguyên RLS và việc thu hồi quyền (PRG-13).

## Câu hỏi còn mở

- Đã quyết: test của PRG-10 coi ràng buộc `game` trong migration sau cùng có nó là bản cuối. Từ giai đoạn 3a bản cuối là
  `0004`, phải là `('math', 'memory', 'science', 'daily')` (test-writer sửa test PRG-10 theo đó); ràng buộc ở `0001` vẫn
  chỉ `'math'`, `0003` vẫn `('math', 'memory')`. PRG-13 kiểm riêng nội dung `0003`, PRG-14 kiểm riêng nội dung `0004`.
- Đã quyết (3b): bản cuối của ràng buộc `game` để test PRG-10 coi là `0005`, phải là
  `('math', 'memory', 'science', 'daily', 'logic', 'code')` (test-writer sửa test PRG-10 theo đó); `0004` vẫn bốn giá trị,
  PRG-14 kiểm riêng nội dung `0004`, PRG-16 kiểm riêng nội dung `0005`.
- Đã quyết (3c): bản cuối của ràng buộc `game` để test PRG-10 coi là `0006`, phải là
  `('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading')` (test-writer sửa test PRG-10 theo đó); `0005` vẫn sáu
  giá trị, PRG-16 kiểm riêng nội dung `0005`, PRG-18 kiểm riêng nội dung `0006`.
- Đã quyết (3a): không đổi giới hạn `params` và `answer` của PRG-02; Science Quiz dùng `hint_used` (cột có sẵn từ `0001`)
  cho 50:50, không cần cột mới.
