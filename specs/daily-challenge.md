# Spec: Daily Challenge, thử thách mỗi ngày

- **Mã tiền tố:** `DLY`
- **Trạng thái:** nháp (giai đoạn 3a)
- **File liên quan:** `lib/game/daily.ts`, `lib/game/logic.ts`, `components/Daily.tsx`, `components/ScienceChoices.tsx`, `app/daily/page.tsx`,
  `lib/game/science.ts`, `lib/game/templates.ts`, `lib/game/schedule.ts`, `lib/server/progress.ts`,
  `supabase/migrations/0004_science_daily.sql`

## Mục tiêu

Mỗi ngày (giờ Nhật) có đúng 5 câu giống nhau cho mọi bé trên mọi máy: 2 toán, 2 khoa học, 1 câu dãy số. Mỗi bé chơi một
lần mỗi ngày, được 1–3 sao, và giữ chuỗi ngày chơi liên tiếp.

## Ngoài phạm vi

- Ép chơi một lần mỗi ngày ở máy chủ: bản ghi `kl_daily_<profileId>` chỉ là tiện ích phía máy, không phải kiểm soát bảo
  mật. Máy chủ vẫn chỉ nhận và ghi kết quả (xem phần bảo mật).
- Đưa câu toán của Daily vào lịch ôn: kết quả `daily` chỉ được lưu, không tạo hay sửa `kid_reviews` (PRG-11).
- Đề thay đổi theo tầng của từng bé: cả 5 câu giống nhau cho mọi bé (DLY-03), nên không đọc tầng cá nhân.
- Lưu chuỗi ngày hay kỷ lục lên máy chủ; bảng xếp hạng; huy hiệu; nhắc nhở.
- Chơi bù ngày đã qua, hay chơi lại trong ngày.
- Gợi ý, 50:50 hay hỏi lại câu sai trong Daily.

## Tiêu chí chấp nhận

### Ngày và đề

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DLY-01 | `dailyKey(now)` trả ngày giờ Nhật dạng `YYYY-MM-DD` (dùng lại `tokyoToday` của `lib/game/schedule.ts`): `2026-03-04T14:59:59Z` → `2026-03-04`, `2026-03-04T15:00:00Z` → `2026-03-05`. | unit |
| DLY-02 | `buildDaily(date)` trả đúng 5 câu đánh số 1–5 theo thứ tự: toán, khoa học, toán, khoa học, dãy số. Chuỗi `date` không khớp `YYYY-MM-DD` hay không phải ngày có thật (ví dụ `2026-02-30`) thì ném lỗi. | unit |
| DLY-03 | Cùng `date` thì `buildDaily` trả cùng kết quả (so sánh sâu bằng nhau), không phụ thuộc hồ sơ, múi giờ máy hay giờ hiện tại (hàm chỉ nhận `date`); với 30 ngày liên tiếp có ít nhất 25 bộ đề khác nhau; seed là băm ổn định của chuỗi ngày. | unit |
| DLY-04 | Hai câu toán dùng tầng 1, sinh bằng `generate` từ hai mẫu khác nhau có đáp số là một số nguyên nhập một ô (loại `value`; không dùng phương trình hay biểu thức hai ô); `answer` là số nguyên. Với 100 ngày liên tiếp luôn thỏa. | unit |
| DLY-05 | Hai câu khoa học lấy từ kho tầng 2 của `content/science.json`, thuộc hai chủ đề khác nhau, theo seed ngày; thứ tự lựa chọn xáo theo seed ngày (cùng ngày thì giống nhau). Với 100 ngày liên tiếp luôn thỏa. | unit |
| DLY-06 | `generateLogic(seed)` sinh dãy 5 số nguyên đã biết và một số cần tìm là số tiếp theo (`answer` nguyên); mọi số trong dãy và `answer` có giá trị tuyệt đối tối đa 10000; cùng seed cho cùng kết quả; với seed 1–200 xuất hiện đủ cả 5 loại `arith`, `geo2`, `geo3`, `alt`, `square`; mỗi dãy kèm một câu giải thích tiếng Anh ngắn (1–80 ký tự). | unit |
| DLY-07 | Mỗi loại đúng luật: `arith` cộng d cố định (d từ 2 đến 9, số đầu từ 1 đến 20); `geo2` nhân 2 và `geo3` nhân 3 (số đầu từ 1 đến 5); `alt` luân phiên cộng a rồi trừ b (a từ 3 đến 9, b từ 1 đến a − 1, số đầu từ 5 đến 20, dãy hiện cả hai bước, số tiếp theo ứng với bước kế tiếp); `square` là các bình phương liên tiếp (số hạng đầu là n² với n từ 1 đến 6). Kiểm bằng cách tính lại từ `kind` và các tham số mà không dùng lại hàm sinh. | unit |

### Chơi một lần mỗi ngày và chuỗi ngày

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DLY-08 | `canPlay(prev, today)` là false chỉ khi `prev.lastDate` bằng `today`; `prev` là null, `lastDate` là ngày trước đó, hoặc `lastDate` sau `today` (đồng hồ máy bị lùi) thì true. | unit |
| DLY-09 | `streakAfter(prev, today)`: `prev` null → `{ lastDate: today, streak: 1, best: 1 }`; `lastDate` là ngày liền trước `today` → `streak` tăng 1; `lastDate` cách từ 2 ngày trở lên hoặc sau `today` → `streak` về 1; `lastDate` bằng `today` → giữ nguyên; `best` = max(`best`, `streak` mới), không bao giờ giảm. Ví dụ `2026-12-31` rồi `2027-01-01` là liên tiếp. | unit |
| DLY-10 | Bản ghi lưu trong `localStorage` khóa `kl_daily_<profileId>`, JSON `{ lastDate, streak, best, correct, stars }`; mỗi bé trên cùng máy có bản ghi riêng; giá trị hỏng, không phải JSON, `lastDate` không đúng định dạng, hay số ngoài khoảng (`streak`, `best` nguyên 0–99999, `correct` 0–5, `stars` 0–3) thì coi như chưa chơi (null). | unit |
| DLY-11 | Khi làm xong 5 câu thì `finishDaily` trả `{ correct, stars }`: `correct` là số câu đúng, `stars` là 0 khi đúng ≤ 2, 1 khi đúng 3, 2 khi đúng 4, 3 khi đúng 5; chưa trả lời đủ 5 câu thì không có kết quả (null). | unit |

### Ghi kết quả

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DLY-12 | Khi xong 5 câu thì tạo đúng 5 kết quả, `game` `daily`, `step` null, `error_code` null, `time_ms` của riêng câu đó (0–3600000), `correct` đúng/sai, và: câu toán `skill` `daily.math`, `template` là mã mẫu gốc (ví dụ `neg.add`), `tier` 1, `params` `{ n }`, `answer` là chuỗi bé nhập; câu khoa học `skill` `daily.science`, `template` `science.q`, `tier` 2, `params` `{ n, q, pick }` (`q` và `pick` định nghĩa như SCI-12), `answer` là `pick` dạng chuỗi; câu dãy số `skill` `daily.logic`, `template` `daily.logic`, `tier` 1, `params` `{ n, kind }` (`n` là số thứ tự 1–5, `kind` là vị trí loại trong `arith`, `geo2`, `geo3`, `alt`, `square`, tức 0–4), `answer` là chuỗi bé nhập (tối đa 12 ký tự). Mọi kết quả hợp lệ theo PRG-02. | unit |

### Giao diện

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DLY-13 | Khi chưa đăng nhập, `/daily` báo "Please choose your player first." và có liên kết về `/`; khi đã đăng nhập và chưa chơi hôm nay, `/daily` hiện nút "Start" và dòng "5 questions"; bấm thì hiện từng câu một với "Question N of 5". | e2e |
| DLY-14 | Câu toán và câu dãy số dùng `Keypad` hiện có để nhập số nguyên (có dấu âm) và nút gửi riêng; câu khoa học dùng các nút lựa chọn như SCI-15. Sau mỗi câu, vùng `aria-live` hiện "Correct ✓" hoặc "Not quite ✗" (không chỉ dựa vào màu); sai thì hiện đáp án đúng; câu dãy số hiện thêm câu giải thích; câu khoa học hiện `explanation`; có nút "Next" (câu 5 là "Finish"). Không có lượt làm lại câu. | e2e |
| DLY-15 | Sau câu 5, màn kết quả hiện "<C> of 5 correct", "<S> stars" (S = 0 thì hiện lời động viên, không có chữ "Failed" hay "Game over"), "Streak: N day(s)" và "Come back tomorrow"; không có nút chơi lại. Chuỗi và kỷ lục được lưu theo DLY-09. | e2e |
| DLY-16 | Khi đã chơi hôm nay (`lastDate` bằng ngày hiện tại), mở lại `/daily` (kể cả tải lại trang) thì hiện ngay màn kết quả đã lưu (số câu đúng, sao, chuỗi) và "Come back tomorrow", không hiện nút "Start" hay câu hỏi; sang ngày Nhật kế tiếp thì chơi lại được. | e2e |
| DLY-17 | `/daily?date=YYYY-MM-DD` dùng ngày đó thay cho ngày hiện tại (để test xác định); giá trị không hợp lệ thì dùng ngày hiện tại. Cùng ngày thì cùng 5 câu giữa hai lần mở và giữa hai hồ sơ. | e2e |
| DLY-18 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) Kết quả được gửi qua hàng đợi hiện có tới `POST /api/attempts` một lần với đúng 5 kết quả, chỉ sau khi trả lời câu 5; thoát giữa chừng thì không gửi gì và chưa tính là đã chơi; body chỉ có các trường của DLY-12, không chứa mã hồ sơ hay chữ câu hỏi. | e2e |
| DLY-19 | Trang `/daily` không gọi request nào ngoài `/api/*` của Kids Lab và không có liên kết ra trang ngoài; không có lỗi trợ năng mức serious/critical theo axe (màn bắt đầu, từng loại câu, màn kết quả), trên cả desktop và điện thoại; trên điện thoại rộng 360 px không cuộn ngang và mọi nút cao rộng ít nhất 44 px. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài (DLY-19). Đề được sinh trên trình duyệt từ
  ngày và nội dung tĩnh trong repo; không cần máy chủ nào cho đề.
- Dữ liệu ghi lên Supabase: 5 dòng `kid_attempts` mỗi ngày mỗi bé, chỉ gồm loại câu, tầng, số thứ tự, đáp án dạng số,
  đúng/sai, thời gian. Mã hồ sơ lấy từ cookie phía máy chủ (PRG-01). Đáp án là số nguyên bé nhập hay chỉ số lựa chọn,
  tối đa 12 ký tự; không có chữ tự do.
- Không IP, không User-Agent, không email (PRG-04). Kết quả bị xóa cùng hồ sơ (PRG-10).
- Chuỗi ngày, kỷ lục và kết quả hôm nay chỉ nằm trong `localStorage` của máy, không gửi lên máy chủ, không có tên bé
  (SEC-10). Việc "chơi một lần mỗi ngày" là tiện ích phía trình duyệt: xóa dữ liệu trình duyệt hay đổi đồng hồ máy vẫn
  chơi lại được, và máy chủ không chặn, vì tiêu chí là khuyến khích thói quen học chứ không phải bảo vệ dữ liệu.
- Đường đi khóa không đổi: chỉ `lib/server/` dùng `SUPABASE_SECRET_KEY`, `SESSION_SECRET`.

## Câu hỏi còn mở

Đã quyết (giai đoạn 3a):

- Đề giống hệt nhau cho mọi bé nên cố định tầng: toán tầng 1, khoa học tầng 2, dãy số không chia tầng (ghi tầng 1). Không
  đọc tầng cá nhân của bé (khác bản nháp đầu có nhắc `ctx`); `buildDaily` chỉ nhận ngày.
- Chỉ lấy toán loại một ô số (DLY-04) để dùng `Keypad` đơn giản và `step` null.
- Kết quả ghi cùng lúc sau câu 5 (DLY-18), không ghi từng câu, để thoát giữa chừng không để lại dòng dở và không bị ghi hai lần.
- Câu toán Daily ghi `skill` `daily.math` và không vào `kid_reviews`, để khỏi đếm đôi với Math Dojo (PRG-11).
- 0–2 câu đúng thì 0 sao với lời động viên; chuỗi ngày vẫn tăng vì chỉ cần chơi xong 5 câu (chuỗi tính theo ngày chơi, không theo điểm).
- Đồng hồ máy lùi về trước `lastDate` thì cho chơi và chuỗi về 1 (DLY-08, DLY-09), chấp nhận vì không phải kiểm soát bảo mật.
- `?date=` (DLY-17) cho phép chơi ngày bất kỳ cho mục đích test; cũng chấp nhận được vì chỉ là tiện ích như trên, nhưng dữ
  liệu `lastDate` sẽ ghi ngày đó.

## Quy ước cho test

- `/daily?date=YYYY-MM-DD` (DLY-17).
- Bản ghi ở khóa `kl_daily_<profileId>` (DLY-10); hàng đợi kết quả dùng `kl_queue_<profileId>` có sẵn.
- Nút: "Start", "Next", "Finish"; vùng kết quả có `data-testid="daily-result"`.
- API của `lib/game/daily.ts` (hợp đồng đầy đủ ở chú thích đầu `tests/unit/daily-game.test.js`): `dailyKey`, `buildDaily`,
  `canPlay`, `streakAfter`, `finishDaily`, `loadDaily`, `saveDaily`, `toAttempts`; `lib/game/logic.ts` (chú thích đầu
  `tests/unit/daily-logic.test.js`): `KINDS`, `generateLogic`. `buildDaily` trả mỗi câu kèm `n`, `type` (`math`, `science`,
  `logic`) và các trường để hiển thị và tính kết quả; `toAttempts(deck, answers)` nhận `answers[i] = { given, correct, time_ms }`
  (`given` của câu khoa học là vị trí đã xáo bé chọn).
- Giao diện (chốt khi viết test, giai đoạn 3a): chữ đề của mỗi câu nằm trong `data-testid="daily-question"`; câu khoa học dùng
  lại lưới `data-testid="science-choices"`; câu toán và dãy số dùng `Keypad` (`data-testid="keypad"`, phím dấu âm tên có chữ
  "negative") và nút "Submit"; trả lời sai câu toán hoặc dãy số thì vùng `aria-live` có "Answer: <số>"; câu dãy số có thêm
  một câu giải thích; màn kết quả có lời động viên khi 0 sao (không có "Failed", "Game over").
