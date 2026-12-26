# Spec: Logic Lab, "Phòng suy luận" (lưới suy luận bằng tiếng Anh)

- **Mã tiền tố:** `LGL`
- **Trạng thái:** nháp (giai đoạn 3b)
- **Sửa đổi sau:** giai đoạn Expert thêm tầng 4 (4 người × 3 loại, xem [expert-tier.md](expert-tier.md)); chỗ nào trong file này nói "ba tầng", "tầng 1–3" hay `stars` ba số thì đọc là bốn tầng, 1–4, bốn số.
- **Sửa 12/2026:** trang đầu của `/logic` là sổ tay vụ án ([tham-tu.md](tham-tu.md)); câu đố lưới ở file này còn nguyên, bốn nút tầng thành
  phần thưởng của từng tập hồ sơ.
- **File liên quan:** `lib/game/logiclab.ts`, `components/LogicLab.tsx`, `app/logic/page.tsx`, `lib/game/rng.ts`,
  `lib/server/progress.ts`, `supabase/migrations/0005_logic_code.sql`

## Mục tiêu

Bé giải các câu đố suy luận kiểu "ai nuôi con gì, ai uống gì" bằng tiếng Anh (trình độ B1): đọc vài manh mối, suy ra từng
người ứng với thứ gì rồi điền vào lưới. Mỗi câu đố được sinh tự động từ `(tầng, seed)` và luôn có **đúng một** đáp án,
nên không có kho câu hỏi viết tay và phụ huynh không cần duyệt nội dung. Ba tầng: 3 người × 1 thuộc tính, 3 người × 2 thuộc
tính, 4 người × 2 thuộc tính.

## Ngoài phạm vi

- Manh mối về vị trí hay thứ tự ("Mia sits next to Leo"): chưa làm.
- Vùng ghi chú / đánh dấu loại trừ trong lưới (chỉ có các ô chọn đáp án).
- Lịch ôn ngắt quãng: kết quả `logic` chỉ được lưu, không tạo `kid_reviews` (PRG-11).
- Gọi dịch vụ ngoài, đọc chữ bằng giọng nói, hẹn giờ đếm ngược, bảng xếp hạng, huy hiệu.
- Lưu tầng đã mở lên máy chủ: tầng và sao chỉ nằm trong `localStorage`.
- Nội dung do bé hay phụ huynh tự nhập. Nội dung duy nhất là danh sách tên và danh sách giá trị cố định trong code
  (LGL-01); không có `content/*.json` mới nên không cần phụ huynh duyệt từng câu đố.

## Tiêu chí chấp nhận

### Dữ liệu cố định và bộ sinh câu đố

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| LGL-01 | `lib/game/logiclab.ts` xuất `NAMES` có ít nhất 12 tên riêng khác nhau (mỗi tên chỉ gồm chữ cái a-z, chữ đầu viết hoa, 2–8 ký tự) và `POOLS` có đúng 6 loại thuộc tính `pet`, `drink`, `hobby`, `color`, `fruit`, `sport`; mỗi loại có ít nhất 6 giá trị khác nhau, mỗi giá trị 2–16 ký tự chỉ gồm chữ thường a-z và khoảng trắng, không chứa `http`, `www.`, `://`, `<`, `>`. | unit |
| LGL-02 | (Sửa ở giai đoạn Expert, xem EXP-12: thêm `tier` 4.) `generatePuzzle(tier, seed)` với `tier` 1, 2, 3 trả `{ tier, seed, people, categories, clues, solution }` đúng cỡ: tầng 1 có 3 người và 1 loại thuộc tính, tầng 2 có 3 người và 2 loại, tầng 3 có 4 người và 2 loại; số manh mối là 3–4 (tầng 1), 5–6 (tầng 2), 7–8 (tầng 3). `people` là tên khác nhau lấy từ `NAMES`; các `categories` (`{ key, values }`) có `key` khác nhau lấy từ `POOLS`, mỗi loại có đúng bằng số người giá trị khác nhau lấy từ đúng loại đó; `solution[c][p]` là chỉ số giá trị của người `p` ở loại `c`, và mỗi `solution[c]` là một hoán vị của `0..n-1`. | unit |
| LGL-03 | (Sửa ở giai đoạn Expert, xem EXP-12, EXP-13: `tier` hợp lệ là 1–4.) Cùng `(tier, seed)` thì `generatePuzzle` trả cùng kết quả (so sánh sâu bằng nhau, kể cả thứ tự manh mối); với seed 1–50 ở mỗi tầng có ít nhất 40 câu đố khác nhau (so sánh JSON). `tier` ngoài 1–3 hay `seed` không phải số nguyên dương thì ném lỗi. | unit |
| LGL-04 | Với mỗi tầng 1, 2, 3 và mỗi seed 1–200, `solve(puzzle)` (duyệt hết mọi cách gán) trả đúng 1 lời giải và lời giải đó bằng `puzzle.solution`; tầng 3 có 576 cách gán mỗi bộ nên chạy trọn bộ test dưới 10 giây. | unit |
| LGL-05 | `solve` là bộ giải thật, không phải luôn trả 1: với câu đố dựng tay thiếu manh mối thì trả nhiều hơn 1 lời giải, với câu đố có manh mối mâu thuẫn thì trả 0, với câu đố đủ manh mối thì trả đúng 1; thêm hay bớt thứ tự manh mối không đổi số lời giải. | unit |
| LGL-06 | Với mỗi tầng và seed 1–200, mọi manh mối đều đúng với `puzzle.solution` (không manh mối nào mâu thuẫn đáp án); không có hai manh mối giống hệt nhau (cùng `text`). | unit |
| LGL-07 | Manh mối là một câu tiếng Anh dựng từ mẫu cố định, bắt đầu bằng chữ hoa, kết thúc bằng dấu chấm, không chứa `undefined`, `NaN`, `[`, `{`: kiểu `direct` ("Mia owns the cat." ), `negative` ("Leo does not own the dog."), `cross` ("The person who owns the dog drinks milk." hoặc có "does not drink milk"). Động từ theo loại: `pet` own/owns kèm "the <giá trị>", `drink` drink/drinks, `hobby` enjoy/enjoys, `color` like/likes, `fruit` eat/eats, `sport` play/plays; câu phủ định dùng "does not <động từ nguyên mẫu>". Tầng 1 chỉ có `direct` và `negative`; tầng 2 và 3 có ít nhất một `cross`. Mỗi manh mối có `kind` và `text`, và `text` nhắc đúng tên người hoặc giá trị được nêu trong các trường có cấu trúc của manh mối. | unit |

### Luật chơi

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| LGL-08 | `pick(state, p, c, v)` đặt giá trị `v` cho người `p` ở loại `c`; đổi ý được (đặt lại ô); chỉ số ngoài phạm vi, ô đã khóa do gợi ý (LGL-11), hay ván đã kết thúc (giải xong hoặc đã xem đáp án) thì bị bỏ qua (trạng thái không đổi). Cho phép tạm thời hai người cùng một giá trị. | unit |
| LGL-09 | `check(state)` chỉ chạy khi mọi ô đã có giá trị; chưa đủ ô thì bị bỏ qua và số lần kiểm không đổi. Khi chạy: số lần kiểm tăng 1 và trả số ô đúng `correctCells` trên tổng `total` (`total` = số người × số loại); nếu mọi ô đúng thì ván giải xong (`solved`). Kết quả chỉ có số ô đúng, không cho biết ô nào đúng. | unit |
| LGL-10 | Sau khi kiểm ít nhất một lần mà chưa giải xong, `hint(state)` điền và khóa đúng một ô theo đáp án: ô đầu tiên theo thứ tự người rồi đến loại (hàng trước, cột sau) mà giá trị hiện tại đang trống hoặc sai; chỉ dùng được một lần mỗi câu đố; trước lần kiểm đầu, sau khi đã dùng, hay khi ván đã kết thúc thì bị bỏ qua. Dùng gợi ý đặt `hint` = 1 và không tăng số lần kiểm. | unit |
| LGL-11 | `giveUp(state)` ("Show answer") chỉ chạy khi đã kiểm ít nhất 2 lần và chưa giải xong: điền toàn bộ đáp án đúng, ván kết thúc với trạng thái `gaveup`; trước đó hoặc khi ván đã kết thúc thì bị bỏ qua. | unit |
| LGL-12 | Số sao: giải xong ở lần kiểm thứ 1 mà không dùng gợi ý là 3, ở lần kiểm thứ 2 là 2, ở lần kiểm thứ 3 trở đi hoặc có dùng gợi ý là 1; ván xem đáp án hay chưa kết thúc là 0. | unit |

### Mở tầng và lưu trên máy

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| LGL-13 | (Sửa ở giai đoạn Expert, xem EXP-14: tối đa 4.) `afterPuzzle(progress, tier, result)`: giải xong mà không dùng gợi ý ở đúng tầng cao nhất đã mở thì tầng đã mở tăng 1 (tối đa 3); giải xong có gợi ý, xem đáp án, hay chơi tầng thấp hơn tầng đã mở thì không mở thêm; tầng đã mở không bao giờ giảm. Sao tốt nhất của từng tầng chỉ tăng, không giảm. | unit |
| LGL-14 | (Sửa ở giai đoạn Expert, xem EXP-01..EXP-03, EXP-14: `unlocked` 1–4, `stars` bốn số, bản ghi cũ ba sao vẫn đọc được.) Tiến độ lưu trong `localStorage` khóa `kl_logic_<profileId>`, JSON `{ unlocked, stars: [s1, s2, s3] }`; theo hồ sơ bé (bé khác trên cùng máy có tiến độ riêng); không có khóa, không phải JSON, không phải object, `unlocked` ngoài 1–3, `stars` không đủ 3 số nguyên hay có sao ngoài 0–3 thì dùng `unlocked` 1 và sao 0; `setItem` ném lỗi thì bỏ qua, không làm hỏng trang. Không gửi tầng lên máy chủ ngoài trường `tier` của kết quả (LGL-15). | unit |

### Ghi kết quả

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| LGL-15 | Mỗi câu đố khi giải xong hoặc xem đáp án tạo đúng một kết quả (kiểm sai rồi chơi tiếp không tạo thêm): `game` `logic`, `skill` `logic.deduction`, `template` `logic.t<tier>`, `tier` của ván, `params` `{ s, checks, hint }` với `s` là `seed % 10000`, `checks` là số lần kiểm, `hint` là 1 nếu đã dùng gợi ý và 0 nếu không; `answer` là số lần kiểm dạng chuỗi; `correct` là true khi giải xong (kể cả có gợi ý) và false khi xem đáp án; `error_code` null; `step` null; `time_ms` là thời gian từ lúc hiện câu đố tới lúc kết thúc (0–3600000); `hint_used` là true nếu đã dùng gợi ý. Mọi kết quả hợp lệ theo PRG-02. | unit |

### Giao diện, trợ năng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| LGL-16 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) (Sửa ở giai đoạn Expert, xem EXP-32: thêm nút "Tier 4 · Expert".) Khi chưa đăng nhập, `/logic` báo "Please choose your player first." và có liên kết về `/`; khi đã đăng nhập, `/logic` hiện 3 nút tầng "Tier 1", "Tier 2", "Tier 3" kèm số sao tốt nhất ("<S> star(s)"); tầng chưa mở có `disabled` và ghi "Locked"; bấm tầng đã mở thì bắt đầu một câu đố với seed ngẫu nhiên. | e2e |
| LGL-17 | (Sửa ở giai đoạn Expert, xem EXP-32: `tier` 1–4.) `/logic?tier=<1-3>&seed=<số nguyên dương>` bỏ qua màn chọn tầng và chơi `generatePuzzle(tier, seed)`, kể cả khi tầng chưa mở; kết thúc câu đố vẫn cập nhật tiến độ theo LGL-13; thiếu hay sai `seed` thì ngẫu nhiên; `tier` thiếu hay không hợp lệ thì hiện màn chọn tầng. | e2e |
| LGL-18 | Màn câu đố hiện danh sách manh mối (`data-testid="logic-clues"`, mỗi manh mối một `<li>` đúng chữ `text`) và lưới đáp án (`data-testid="logic-grid"`): mỗi ô của (người, loại thuộc tính) là một `role="group"` có tên truy cập "<Tên>, <loại>" (ví dụ "Mia, pet") chứa các nút, mỗi nút là một giá trị với `aria-pressed` cho biết đang chọn; chọn được bằng Tab rồi Enter hoặc Space; nút cao rộng ít nhất 44 px. | e2e |
| LGL-19 | Nút "Check" bị `disabled` cho tới khi mọi ô đã có giá trị. Bấm "Check" khi chưa đúng thì vùng `aria-live` hiện "Not yet — N of M correct" (N là số ô đúng, M là tổng số ô), không có chữ "Wrong", "Failed" hay "Game over" và không đánh dấu ô nào đúng hay sai; khi đúng hết thì hiện "Solved ✓" và "<S> stars", các nút chọn bị khóa. | e2e |
| LGL-20 | Nút "Hint" chỉ xuất hiện sau lần "Check" đầu tiên chưa đúng; bấm thì điền và khóa một ô (ô đó `aria-disabled="true"`) rồi nút "Hint" tự khóa; nút "Show answer" chỉ xuất hiện sau ít nhất 2 lần "Check" chưa đúng, bấm thì hiện đáp án đúng trong lưới và hiện "Here is the answer." cùng nút "Next puzzle". | e2e |
| LGL-21 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) Khi câu đố kết thúc thì hiện nút "Next puzzle" (cùng tầng, seed mới) và "Choose tier"; nếu mở tầng mới thì hiện "Tier <N> unlocked". Kết quả được gửi qua hàng đợi hiện có tới `POST /api/attempts`, đúng một kết quả mỗi câu đố, body chỉ có các trường của LGL-15, không chứa mã hồ sơ, tên người, manh mối hay giá trị chữ nào. | e2e |
| LGL-22 | Trang `/logic` không gọi request nào ngoài `/api/*` của Kids Lab và không có liên kết ra trang ngoài; không có lỗi trợ năng mức serious/critical theo axe (màn chọn tầng, màn câu đố, sau khi kiểm chưa đúng, màn giải xong), trên cả desktop và điện thoại. | e2e |
| LGL-23 | Trên khung nhìn điện thoại rộng 360 px, màn câu đố tầng 3 (4 người × 2 loại) không cuộn ngang, và mỗi nút giá trị, "Check", "Hint", "Show answer" cao rộng ít nhất 44 px. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài, không `content/*.json` mới. Tên và giá trị
  nằm trong code (LGL-01); tên người trong câu đố là tên giả cho nhân vật, không liên quan tên bé hay mã hồ sơ.
- Dữ liệu ghi lên Supabase: một dòng `kid_attempts` mỗi câu đố, chỉ gồm tầng, `seed % 10000`, số lần kiểm, có dùng gợi ý
  hay không, đúng/sai, thời gian. Mã hồ sơ lấy từ cookie phía máy chủ (PRG-01). Không có chữ tự do do bé nhập (LGL-21).
- Không IP, không User-Agent, không email (PRG-04). Kết quả bị xóa cùng hồ sơ (PRG-10).
- `localStorage` chỉ giữ tầng đã mở và sao (`kl_logic_<profileId>`), không có tên bé (SEC-11).
- Đường đi khóa không đổi: chỉ `lib/server/` dùng `SUPABASE_SECRET_KEY`, `SESSION_SECRET`.

## Câu hỏi còn mở

Đã quyết (giai đoạn 3b):

- Kết quả `correct` là "giải xong", kể cả có gợi ý; mức độ giúp đỡ nằm ở `hint`/`hint_used` và `checks`.
- Hai người được chọn cùng một giá trị trong lưới (không tự xóa ô khác); chỉ khi bấm "Check" mới biết đúng sai theo số ô.
- "Check" chỉ bấm được khi đủ ô, để số ô đúng có nghĩa và số lần kiểm không bị tăng bởi lần bấm khi chưa điền.
- Gợi ý khóa ô đầu tiên (theo hàng rồi cột) đang trống hoặc sai, để kết quả xác định được và test không cần ngẫu nhiên.
- `params.s = seed % 10000` vì `params` giới hạn ±10000; hai seed cách nhau 10000 có cùng `s` (chấp nhận, chỉ để phân tích).
- Mỗi tầng có một "tầng cao nhất đã mở" duy nhất cho cả game (không theo chủ đề như Science Quiz).
- Bé không có manh mối thứ tự/vị trí ở giai đoạn này; thêm sau sẽ là tiêu chí mới.

## Quy ước cho test

- `/logic?tier=<1-3>&seed=<số nguyên dương>` (LGL-17), giống `/science?...` và `/memory?...`.
- Tiến độ ở khóa `kl_logic_<profileId>` (LGL-14); hàng đợi kết quả dùng khóa `kl_queue_<profileId>` có sẵn.
- Nút: "Tier 1", "Tier 2", "Tier 3", "Check", "Hint", "Show answer", "Next puzzle", "Choose tier". Khối `data-testid`:
  `logic-clues`, `logic-grid`, `logic-result` (chứa "Solved ✓" và "<S> stars" hoặc "Here is the answer.").
- API của `lib/game/logiclab.ts` (hợp đồng chi tiết chốt trong chú thích đầu `tests/unit/logiclab-game.test.js`): `NAMES`, `POOLS`,
  `generatePuzzle`, `solve` (trả mảng mọi lời giải, mỗi lời giải có dạng của `solution`), `start`, `pick`, `check`,
  `hint`, `giveUp`, `status` (`playing` | `solved` | `gaveup`), `starsFor`, `loadProgress`, `saveProgress`, `afterPuzzle`, `toAttempt`.
  Manh mối có `kind` (`direct` | `negative` | `cross`), `text`, và các trường có cấu trúc trỏ tới người/loại/giá trị theo chỉ số.
- Để test e2e xác định được đáp án đúng trên giao diện, test tự gọi `generatePuzzle(tier, seed)` với cùng seed trong Node.
- Rủi ro cho người cài: bộ sinh phải chứng minh duy nhất bằng `solve` trước khi trả về và thử lại bằng seed dẫn xuất
  (xác định) nếu không đủ trong số manh mối cho phép; tầng 4 người × 2 loại là 576 cách gán, đủ nhẹ để duyệt hết.
- Quyết định của test-writer (giai đoạn 3b), chi tiết trong chú thích đầu `tests/unit/logiclab-game.test.js`:
  - Manh mối có trường theo chỉ số: `direct` và `negative` có `{ p, c, v }` (người `p`, loại `c`, giá trị `v` theo
    `categories[c].values`); `cross` có `{ c1, v1, c2, v2, neg }` ("người có giá trị `v1` ở loại `c1` có (hoặc không có, nếu
    `neg`) giá trị `v2` ở loại `c2`", `c1` khác `c2`).
  - Chỉ loại `pet` có "the" trước giá trị ("owns the cat"); các loại khác viết giá trị trần ("drinks milk", "plays tennis").
  - `solve(puzzle)` chỉ đọc `people`, `categories`, `clues` (không đọc `solution`, `seed`), nên test dựng tay được câu đố không có `solution`.
  - Trạng thái ván truy cập bằng hàm: `cells(state)` (`[c][p]`, `null` là ô trống), `isLocked(state, p, c)`, `checkCount`,
    `lastCheck` (`null` hoặc `{ correctCells, total }`), `hintUsed`, `canCheck`, `canHint`, `canGiveUp`, `result` (`null` khi
    đang chơi, ngược lại `{ solved, hint, checks, stars }`). `check(state, elapsedMs = 0)` và `giveUp(state, elapsedMs = 0)`
    nhận thời gian như `answer` của Science Quiz. Thao tác bị bỏ qua trả đúng state cũ (cùng tham chiếu).
  - `afterPuzzle(progress, tier, result)` đọc `result.solved`, `result.hint`, `result.stars`; `toAttempt(state)` trả `null` khi chưa kết thúc.
  - Giao diện: mỗi ô là `role="group"` (tên "<Tên>, <loại>") có `aria-disabled="true"` khi bị khóa do gợi ý; "Solved ✓", "<S> stars"
    và "Here is the answer." nằm trong `logic-result`; "Not yet — N of M correct" nằm trong vùng `aria-live`.
