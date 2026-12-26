# Spec: Code Quest, "Dự đoán robot đi đâu" (tư duy lập trình)

- **Mã tiền tố:** `CQ`
- **Trạng thái:** nháp (giai đoạn 3b)
- **Sửa đổi sau:** giai đoạn Expert thêm tầng 4 (xem [expert-tier.md](expert-tier.md)); chỗ nào trong file này nói "ba tầng", "tầng 1–3" hay `stars` ba số thì đọc là bốn tầng, 1–4, bốn số; hai thuật ngữ Nhật cho phép thêm "達人" ở dòng khái niệm tầng 4.
- **Sửa 12/2026:** cách chơi đoán ở file này thành màn thưởng của từng vùng; cách chơi chính ở [robot-kho-bau.md](robot-kho-bau.md).
- **File liên quan:** `lib/game/codequest.ts`, `components/CodeQuest.tsx`, `app/code/page.tsx`, `lib/game/rng.ts`,
  `lib/server/progress.ts`, `supabase/migrations/0005_logic_code.sql`

## Mục tiêu

Bé đọc một chương trình ngắn bằng tiếng Anh điều khiển con robot trên lưới (đi tới, quay trái, quay phải, lặp, rẽ nhánh
theo điều kiện) rồi **dự đoán** robot dừng ở ô nào bằng cách chạm vào ô đó. Sau khi trả lời, bé xem robot đi từng bước để
hiểu vì sao. Chương trình sinh tự động từ `(tầng, seed)`, nên không có kho câu hỏi viết tay. Ba tầng: cơ bản (lưới 5×5),
vòng lặp 繰り返し (6×6, có tường), điều kiện 条件分岐 (7×7, có tường, lặp lồng và `if`).

## Ngoài phạm vi

- Bé tự soạn hay sửa chương trình: chương trình chỉ hiển thị để đọc, không phải ô nhập.
- Câu hỏi khác ngoài "robot dừng ở ô nào" (hướng cuối, số lần quay, số bước) và chạm chọn hướng sau cùng.
- Hoạt ảnh tự chạy hẹn giờ ("Play"): chỉ có nút "Step" từng bước.
- Lịch ôn ngắt quãng: kết quả `code` chỉ được lưu, không tạo `kid_reviews` (PRG-11).
- Gọi dịch vụ ngoài, tải ảnh hay âm thanh, hẹn giờ đếm ngược, bảng xếp hạng, huy hiệu.
- Lưu tầng đã mở lên máy chủ: chỉ nằm trong `localStorage`.
- Hiện tên tiếng Nhật ngoài hai thuật ngữ 繰り返し và 条件分岐 ở tiêu đề khái niệm.

## Quy ước của thế giới robot

- Lưới `size × size`, ô `(x, y)` với `x` là cột và `y` là hàng, đếm từ 0, `(0, 0)` ở góc trên trái. Hướng `N` (lên, `y` giảm),
  `E` (sang phải, `x` tăng), `S`, `W`. Trên giao diện, hàng và cột đếm từ 1 ("Row 2, column 3" là `x` = 2, `y` = 1).
- `move`: đi một ô theo hướng đang quay mặt; nếu ô phía trước ngoài lưới hay là tường thì robot đứng yên và **không có lỗi**
  (không đổi hướng). `turn left` và `turn right` quay 90° tại chỗ (từ `N`, trái là `W`, phải là `E`).
- `repeat N times { … }` chạy khối bên trong đúng `N` lần (N từ 2 đến 4 do bộ sinh sinh ra).
- `if wall ahead { … } else { … }`: điều kiện đúng khi ô phía trước là tường hoặc ngoài lưới, kiểm tra tại thời điểm chạy
  mỗi lần dòng đó được thực hiện.

## Tiêu chí chấp nhận

### Bộ sinh chương trình

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CQ-01 | (Sửa ở giai đoạn Expert, xem EXP-15: thêm `tier` 4, `tier` hợp lệ 1–4.) `generateProgram(tier, seed)` với `tier` 1, 2, 3 trả `{ tier, seed, size, walls, start, program }`: `size` là 5, 6, 7; số tường (`walls`, ô `{ x, y }` khác nhau trong lưới) là 0 (tầng 1), 2–4 (tầng 2), 4–7 (tầng 3); `start` là `{ x, y, dir }` nằm trong lưới, không phải tường, `dir` thuộc `N`, `E`, `S`, `W`. Tổng số lệnh trong chương trình (đếm mọi nút, kể cả `repeat` và `if`) là 4–10 (tầng 1), 5–12 (tầng 2), 6–16 (tầng 3). `tier` ngoài 1–3 hay `seed` không phải số nguyên dương thì ném lỗi. | unit |
| CQ-02 | (Tầng 4 theo EXP-16; tầng 1–3 không đổi.) Chương trình chỉ dùng lệnh được phép theo tầng: tầng 1 chỉ `move`, `left`, `right`; tầng 2 thêm `repeat` (không lồng, `N` 2–4) và có ít nhất một `repeat`; tầng 3 thêm `repeat` lồng tối đa 2 cấp và `if`/`else`, có ít nhất một `repeat` và một `if`. Mỗi nút là `{ op: 'move' }`, `{ op: 'left' }`, `{ op: 'right' }`, `{ op: 'repeat', n, body }` hoặc `{ op: 'if', then, else }`, khối con không rỗng. | unit |
| CQ-03 | Cùng `(tier, seed)` thì `generateProgram` trả cùng kết quả (so sánh sâu bằng nhau); với seed 1–50 ở mỗi tầng có ít nhất 40 chương trình khác nhau (so sánh JSON). | unit |
| CQ-04 | Với mỗi tầng và seed 1–200, chạy `run` cho ra ô cuối khác ô xuất phát, ô cuối không phải tường, số lệnh đã chạy không quá 100 và không chạm giới hạn 500 bước. | unit |
| CQ-05 | `renderProgram(program)` trả mảng dòng chữ: `move`, `turn left`, `turn right`, `repeat <N> times {`, `}`, `if wall ahead {`, `} else {`, `}`; thụt lề 2 khoảng trắng cho mỗi cấp lồng; chương trình mẫu dựng tay cho đúng các dòng mong đợi. | unit |

### Trình thông dịch

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CQ-06 | `run(program, start, grid)` (`grid` là `{ size, walls }`) trả `{ final, path, steps, capped }`. Với chương trình dựng tay: `move` đi một ô theo hướng; `turn left` / `turn right` đổi hướng đúng (N→W→S→E→N cho trái); `final` là `{ x, y, dir }`; `path[0]` là `start` và `path` có đúng `steps + 1` phần tử, mỗi phần tử ứng với một lệnh `move`/`turn` đã chạy. | unit |
| CQ-07 | Khi ô phía trước là tường hay ngoài lưới thì `move` không đổi vị trí và hướng, vẫn tính là một bước trong `path`, không ném lỗi. | unit |
| CQ-08 | `repeat n { … }` chạy khối đúng `n` lần; `repeat` lồng nhân số lần; `if wall ahead` chạy nhánh `then` khi ô phía trước là tường hoặc ngoài lưới và nhánh `else` trong trường hợp còn lại, được tính lại mỗi lần dòng đó chạy (trong một `repeat`, lần đầu và lần sau có thể rẽ nhánh khác nhau). | unit |
| CQ-09 | Chương trình dựng tay chạy quá 500 bước (ví dụ `repeat 99` lồng `repeat 99`) thì `run` dừng đúng ở 500 bước với `capped: true` và không treo; chương trình bình thường có `capped: false`. | unit |

### Phiên 5 câu, sao, mở tầng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CQ-10 | `sessionSeeds(base)` trả đúng 5 seed là số nguyên dương khác nhau, cùng `base` thì cùng kết quả, `base` khác thì khác; câu thứ `n` (1–5) của phiên dùng `generateProgram(tier, sessionSeeds(base)[n - 1])`. | unit |
| CQ-11 | `answer(state, x, y)` chỉ nhận một lần cho mỗi câu: ghi ô bé chọn, đúng khi `(x, y)` bằng ô cuối của `run`; ô ngoài lưới, ô tường, hay đã trả lời câu đó rồi thì bị bỏ qua (trạng thái không đổi); câu đã trả lời mới chuyển sang câu kế được (`next`), và sau câu thứ 5 phiên kết thúc. | unit |
| CQ-12 | Khi phiên kết thúc, `finish(state)` trả `{ correct, total, stars }` với `total` là 5 và số sao là 0 khi `correct` ≤ 2, 1 khi 3, 2 khi 4, 3 khi 5; phiên chưa kết thúc thì trả null. | unit |
| CQ-13 | (Sửa ở giai đoạn Expert, xem EXP-19: tối đa 4.) `afterSession(progress, tier, result)`: phiên có `correct` ≥ 3 ở đúng tầng cao nhất đã mở thì tầng đã mở tăng 1 (tối đa 3); `correct` ≤ 2 hay chơi tầng thấp hơn tầng đã mở thì không đổi; tầng đã mở không bao giờ giảm; sao tốt nhất của từng tầng chỉ tăng. | unit |
| CQ-14 | (Sửa ở giai đoạn Expert, xem EXP-01..EXP-03, EXP-19: `unlocked` 1–4, `stars` bốn số, bản ghi cũ ba sao vẫn đọc được.) Tiến độ lưu trong `localStorage` khóa `kl_code_<profileId>`, JSON `{ unlocked, stars: [s1, s2, s3] }`, theo hồ sơ bé; không có khóa, không phải JSON, không phải object, `unlocked` ngoài 1–3, `stars` không đủ 3 số nguyên hay sao ngoài 0–3 thì dùng `unlocked` 1 và sao 0; `setItem` ném lỗi thì bỏ qua. Không gửi tầng lên máy chủ ngoài trường `tier` của kết quả (CQ-15). | unit |

### Ghi kết quả

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CQ-15 | (Sửa ở giai đoạn Expert, xem EXP-19: tầng 4 có `skill` `code.expert`, `template` `code.t4`.) Mỗi câu khi bé kiểm tra đáp án tạo đúng một kết quả: `game` `code`, `skill` `code.basic` (tầng 1), `code.loop` (tầng 2), `code.cond` (tầng 3), `template` `code.t<tier>`, `tier`, `params` `{ x, y, n }` với `x`, `y` là ô bé chọn (0–6) và `n` là thứ tự câu trong phiên (1–5), `answer` là `"x,y"` (tối đa 40 ký tự), `correct` là đúng/sai, `error_code` null, `step` null, `time_ms` là thời gian từ lúc hiện câu tới lúc kiểm tra (0–3600000), `hint_used` false. Mọi kết quả hợp lệ theo PRG-02. | unit |

### Giao diện, trợ năng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CQ-16 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) (Sửa ở giai đoạn Expert, xem EXP-33: thêm nút "Tier 4 · Expert".) Khi chưa đăng nhập, `/code` báo "Please choose your player first." và có liên kết về `/`; khi đã đăng nhập, `/code` hiện 3 nút tầng "Tier 1 · Basic", "Tier 2 · Loop", "Tier 3 · Condition" kèm số sao tốt nhất ("<S> star(s)"); tầng chưa mở có `disabled` và ghi "Locked"; bấm tầng đã mở thì bắt đầu phiên 5 câu với seed ngẫu nhiên. | e2e |
| CQ-17 | (Sửa ở giai đoạn Expert, xem EXP-33: `tier` 1–4.) `/code?tier=<1-3>&seed=<số nguyên dương>` bỏ qua màn chọn tầng và chơi phiên với `base` = `seed`, kể cả khi tầng chưa mở; kết thúc phiên vẫn cập nhật tiến độ theo CQ-13; thiếu hay sai `seed` thì ngẫu nhiên; `tier` thiếu hay không hợp lệ thì hiện màn chọn tầng. | e2e |
| CQ-18 | (Sửa ở giai đoạn Expert, xem EXP-33: tầng 4 có dòng "Expert · 達人".) Màn câu hỏi hiện "Question N of 5", câu hỏi "Where does the robot end up?", chương trình trong khối chữ đơn cách `data-testid="code-program"` (đúng các dòng của `renderProgram`, không có nút hay ô nhập bên trong), và với tầng 2, 3 một dòng khái niệm: "Loop · 繰り返し" (tầng 2), "Condition · 条件分岐" (tầng 3); tầng 1 không có dòng này. | e2e |
| CQ-19 | Lưới (`data-testid="code-grid"`) gồm `size × size` nút: tên truy cập "Row R, column C" (đếm từ 1); ô xuất phát có thêm ", robot start, facing <north/east/south/west>" và hiện mũi tên ▲ ► ▼ ◄ theo hướng; ô tường hiện ■, tên có ", wall" và `aria-disabled="true"`, bấm vào không chọn được. Chọn một ô bằng chạm hoặc Tab rồi Enter/Space thì ô đó có `aria-pressed="true"` (chỉ một ô được chọn, chọn lại ô khác thì đổi). | e2e |
| CQ-20 | Nút "Check" bị `disabled` cho tới khi đã chọn một ô. Bấm "Check" thì vùng `aria-live` hiện "Correct ✓" hoặc "Not quite ✗" và câu giải thích "The robot ends at row R, column C, facing <hướng>."; ô đúng có dấu ✓ trong chữ, ô bé chọn sai có dấu ✗ (không chỉ dựa vào màu); lưới bị khóa; nút "Next" (câu cuối là "Finish") xuất hiện. Chỉ kiểm được một lần mỗi câu. | e2e |
| CQ-21 | Sau khi kiểm tra, khối "Trace" (`data-testid="code-trace"`) hiện nút "Step". Mỗi lần bấm "Step" hiện "Step k of K" (K là số bước của `run`), dòng lệnh vừa chạy (`move`, `turn left` hoặc `turn right`) và vị trí robot "row R, column C, facing <hướng>" khớp `path[k]`, đồng thời robot ▲ ► ▼ ◄ hiện ở ô đó trên lưới; ở bước K nút "Step" bị `disabled` và hiện "Done". Không cần hẹn giờ; trace có thể bỏ qua mà không ảnh hưởng đến "Next". | e2e |
| CQ-22 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) Khi phiên kết thúc thì hiện "<C> of 5 correct" và "<S> stars" (S = 0 thì hiện lời động viên, không có chữ "Failed" hay "Game over"); nếu mở tầng mới thì hiện "Tier <N> unlocked"; có nút "Choose tier" và "Play again" (cùng tầng, seed ngẫu nhiên mới). | e2e |
| CQ-23 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) Trên `/code`, kết quả của mỗi câu được gửi qua hàng đợi hiện có tới `POST /api/attempts` (đúng 5 kết quả mỗi phiên); body chỉ có các trường của CQ-15, không chứa mã hồ sơ hay chữ nào của chương trình. | e2e |
| CQ-24 | Trang `/code` không gọi request nào ngoài `/api/*` của Kids Lab và không có liên kết ra trang ngoài; không có lỗi trợ năng mức serious/critical theo axe (màn chọn tầng, màn câu hỏi, sau khi kiểm tra có trace, màn kết thúc), trên cả desktop và điện thoại. | e2e |
| CQ-25 | Trên khung nhìn điện thoại rộng 360 px, lưới 7×7 của tầng 3 nằm vừa chiều ngang (không cuộn ngang), mỗi ô cao rộng ít nhất 44 px, và các nút "Check", "Step", "Next" cao rộng ít nhất 44 px. | e2e |
| CQ-26 | Sau khi kiểm tra, màn câu hỏi có thêm khối "Walkthrough" (`data-testid="code-steps"`, danh sách có số) liệt kê TOÀN BỘ các bước robot đi, không cần bấm "Step": dòng đầu "Start: row R, column C, facing <hướng>", rồi mỗi lệnh đã chạy (theo `run.path`) một dòng "<k>. move", "<k>. turn left" hay "<k>. turn right" kèm vị trí sau lệnh theo mẫu "row R, column C, facing <hướng>"; lệnh `move` bị tường hay mép lưới chặn (vị trí không đổi) ghi "<k>. move: blocked, stays at row R, column C, facing <hướng>"; dòng cuối "Ends at row R, column C, facing <hướng>". Chương trình không có lệnh nào thì chỉ có dòng đầu và dòng cuối. Khối chỉ hiện sau khi kiểm tra (không lộ đáp án trước), ở cả câu đúng lẫn sai, mọi tầng, và không nằm trong vùng `aria-live` của "Correct ✓/Not quite ✗". | unit (`walkthrough`), e2e |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài, không `content/*.json` mới. Chương trình chỉ
  là chữ hiển thị, không được thực thi bằng `eval` hay `Function`: trình thông dịch chạy trên cấu trúc dữ liệu (CQ-06).
- Dữ liệu ghi lên Supabase: một dòng `kid_attempts` mỗi câu, chỉ gồm tầng, ô bé chọn (`x`, `y`), thứ tự câu, đúng/sai,
  thời gian. Mã hồ sơ lấy từ cookie phía máy chủ (PRG-01). Không có chữ tự do do bé nhập (CQ-23).
- Không IP, không User-Agent, không email (PRG-04). Kết quả bị xóa cùng hồ sơ (PRG-10).
- `localStorage` chỉ giữ tầng đã mở và sao (`kl_code_<profileId>`), không có tên bé (SEC-11).
- Đường đi khóa không đổi: chỉ `lib/server/` dùng `SUPABASE_SECRET_KEY`, `SESSION_SECRET`.

## Câu hỏi còn mở

Đã quyết (giai đoạn 3b):

- Mở tầng khi phiên có ít nhất 3 câu đúng (cùng ngưỡng 1 sao); chơi lại tầng đã mở chỉ tăng sao.
- Chỉ hỏi ô cuối, không hỏi hướng; giải thích vẫn nêu hướng cuối cho bé học.
- Không ghi `seed` hay ô đúng vào `params` (giữ `{ x, y, n }` như đã chốt): từ dữ liệu chỉ biết bé chọn ô nào, đúng hay sai.
  Nếu sau này phụ huynh muốn xem lại chương trình thì thêm khóa `s` (còn trống 5 khóa) bằng một tiêu chí mới.
- `move` bị chặn là bước không có hiệu lực nhưng vẫn là một bước trong trace, để bé thấy robot "đụng tường".
- Giới hạn chạy 500 bước chỉ là lưới an toàn cho `run`; bộ sinh giữ số bước chạy ≤ 100 (CQ-04).
- Tầng 1 không có `repeat` và `if`; tầng 2 không có `if`.

## Quy ước cho test

- `/code?tier=<1-3>&seed=<số nguyên dương>` (CQ-17), giống `/logic?...`.
- Tiến độ ở khóa `kl_code_<profileId>` (CQ-14); hàng đợi kết quả dùng khóa `kl_queue_<profileId>` có sẵn.
- Nút: "Tier 1 · Basic", "Tier 2 · Loop", "Tier 3 · Condition", "Check", "Step", "Next", "Finish", "Choose tier", "Play again".
  Khối `data-testid`: `code-program`, `code-grid`, `code-trace`, `code-result`.
- Hướng hiển thị: `N` là "north" ▲, `E` "east" ►, `S` "south" ▼, `W` "west" ◄.
- API của `lib/game/codequest.ts` (hợp đồng chi tiết chốt trong chú thích đầu `tests/unit/codequest-game.test.js`):
  `generateProgram`, `run`, `renderProgram`, `sessionSeeds`, `start`, `question`, `answer`, `next`, `isDone`, `finish`,
  `loadProgress`, `saveProgress`, `afterSession`, `toAttempt`. `run(program, start, grid)` nhận chương trình là mảng nút
  (CQ-02), trả `path` là mảng `{ x, y, dir }`.
- Để test e2e biết ô đúng, test tự gọi `generateProgram` và `run` với cùng `base` và `sessionSeeds` trong Node.
- Rủi ro cho người cài: bộ sinh cần vòng thử lại xác định (seed dẫn xuất) cho tới khi chương trình đạt CQ-01..CQ-04
  (ô cuối khác ô xuất phát, đủ `repeat`/`if` theo tầng); lưới 7×7 mà nút phải ≥ 44 px đòi hỏi bố cục chặt trên 360 px.
- Quyết định của test-writer (giai đoạn 3b), chi tiết trong chú thích đầu `tests/unit/codequest-game.test.js`:
  - `path[k]` (k ≥ 1) có thêm trường `op` (`move` | `left` | `right`) là lệnh vừa chạy, để màn "Trace" (CQ-21) hiện dòng lệnh.
  - `run` đếm mỗi lệnh `move`/`left`/`right` đã chạy (kể cả `move` bị chặn) là một bước; `repeat`/`if` không tính. `capped` là
    true chỉ khi sau 500 bước vẫn còn lệnh phải chạy (chương trình dài đúng 500 bước thì `capped` false).
  - "`repeat` lồng tối đa 2 cấp" đếm số `repeat` lồng nhau trên một nhánh (kể cả khi có `if` xen giữa): tối đa 2.
  - Phiên: `start(tier, base)`; `question(state)` trả `{ number, of: 5, puzzle, result }` (`puzzle` là kết quả `generateProgram`,
    `result` là kết quả `run`); `answer(state, x, y, elapsedMs = 0)`; `feedback(state)` (`null` hoặc `{ ok, x, y, final }`);
    `finish(state)`; `toAttempts(state)` (số nhiều, mỗi câu đã trả lời một kết quả, thay cho `toAttempt` ở danh sách trên).
    Thao tác bị bỏ qua trả đúng state cũ (cùng tham chiếu). `afterSession(progress, tier, result)` đọc `result.correct`.
  - Giao diện: nút "Step" luôn tên "Step" (ở bước cuối chỉ `disabled`), chữ "Done" nằm trong `code-trace`; dòng vị trí trong
    trace viết thường "row R, column C, facing <hướng>"; "Correct ✓"/"Not quite ✗" và "The robot ends at …" nằm trong vùng `aria-live`.
