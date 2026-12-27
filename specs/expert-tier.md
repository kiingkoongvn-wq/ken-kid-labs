# Spec: Tầng Expert (達人) cho Science Quiz, Logic Lab, Code Quest và cấp B3 cho STEM Reading

- **Mã tiền tố:** `EXP`
- **Trạng thái:** nháp (giai đoạn 4, nhánh `claude/tang-expert`)
- **File liên quan:** `lib/game/tiers.ts`, `lib/game/science.ts`, `lib/game/logiclab.ts`, `lib/game/codequest.ts`, `lib/game/reading.ts`,
  `content/science.json`, `content/reading.json`, `components/Science.tsx`, `components/LogicLab.tsx`, `components/CodeQuest.tsx`,
  `components/Reading.tsx`, `app/parents/page.tsx`, `lib/server/progress.ts`, `supabase/migrations/0007_expert_tier.sql`

## Mục tiêu

Bé lớp 7–8 Nhật (中1–中2) học xong các tầng hiện có vẫn còn bài khó hơn để rèn tiếng Anh nâng cao hướng STEM và tư duy
logic. Thêm một tầng cao nhất cho ba game: Science Quiz tầng 4 "Expert" (kiến thức lớp 8–9, câu suy luận và ứng dụng),
Logic Lab tầng 4 (lưới 4 người × 3 loại thuộc tính), Code Quest tầng 4 (chương trình dài, vòng lặp lồng ba cấp, `if` lồng
nhau); và cấp B3 cho STEM Reading (đoạn dài hơn B2). Tầng mới mở theo đúng luật mở tầng hiện có, dữ liệu cũ trên máy và
trên máy chủ vẫn dùng được.

## Ngoài phạm vi

- Toán 中2 (Math Dojo): làm ở pull request sau. Memory Match: không đổi (giữ 3 tầng riêng của nó, `MemTier`).
- Daily Challenge: không đổi; vẫn lấy câu khoa học từ tầng 2 (DLY-xx), không bao giờ lấy câu tầng 4.
- Lệnh mới cho Code Quest (biến, `while`, hàm): tầng 4 chỉ dùng các lệnh hiện có (`move`, `left`, `right`, `repeat`, `if wall ahead`);
  trình thông dịch và `renderProgram` không đổi hành vi, chỉ phải chạy đúng với khối lồng sâu hơn.
- Manh mối kiểu vị trí/thứ tự cho Logic Lab (đã ngoài phạm vi ở LGL); tầng 4 chỉ dùng ba kiểu `direct`, `negative`, `cross`.
- Tầng thứ năm hay cấp B4; phần thưởng, huy hiệu, bảng xếp hạng riêng cho Expert.
- Lịch ôn ngắt quãng (PRG-11 giữ nguyên: chỉ `math` tạo `kid_reviews`).
- Tự động mở Expert cho hồ sơ cũ dựa trên sao đã có: không; xem "Quyết định đã chốt".
- Lưu tầng đã mở lên máy chủ: vẫn chỉ nằm trong `localStorage`.
- Cờ "đã duyệt" trong nội dung: không có. Nội dung mới do Claude soạn; **phụ huynh phải đọc duyệt phần tầng 4 của
  `content/science.json` và toàn bộ các đoạn B3 trong `content/reading.json` (đúng khoa học, hợp tuổi, tiếng Anh tự nhiên,
  đáp án đúng duy nhất) trước khi merge**; mô tả pull request phải nhắc việc này. Đây là việc của người, không phải tiêu chí
  tự động. Mọi tiêu chí chất lượng nội dung bên dưới chỉ chặn lỗi máy móc, không thay việc duyệt này.

## Tiêu chí chấp nhận

### Dùng chung: `lib/game/tiers.ts` (Logic Lab, Code Quest)

Mở rộng từ 3 lên 4 tầng mà không phá logic cũ: `Tier` là 1–4, `TierProgress` là `{ unlocked: Tier, stars: [s1, s2, s3, s4] }`.
Tên hàm giữ nguyên (`freshTiers`, `loadTiers`, `saveTiers`, `bumpTiers`).

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| EXP-01 | `freshTiers()` trả `{ unlocked: 1, stars: [0, 0, 0, 0] }`. `loadTiers` với bản ghi `{ unlocked: U, stars: [4 số] }` có `U` nguyên 1–4 và mỗi sao nguyên 0–3 trả đúng giá trị đó. Với bản ghi **cũ** có `stars` đúng 3 số thì trả `stars` giữ nguyên ba số đầu và thêm số thứ tư là 0, `unlocked` giữ nguyên (ví dụ `{ unlocked: 3, stars: [3, 2, 1] }` thành `{ unlocked: 3, stars: [3, 2, 1, 0] }`; `{ unlocked: 1, stars: [0, 0, 0] }` thành `{ unlocked: 1, stars: [0, 0, 0, 0] }`). Việc đọc không ghi gì vào bộ nhớ. | unit |
| EXP-02 | `loadTiers` trả `freshTiers()` và không ném lỗi khi: không có khóa; chuỗi rỗng; không phải JSON; JSON là `null`, số, chuỗi hay mảng; `unlocked` thiếu, 0, 5, 2.5, `"3"`, `null`; `stars` thiếu, không phải mảng, có 0, 1, 2 hay 5 phần tử; một sao là −1, 4, 1.5, `"2"`, `null` hay `NaN`; `getItem` ném lỗi. Không dùng phần hợp lệ của bản ghi hỏng (hỏng thì dùng mặc định cả bản ghi). | unit |
| EXP-03 | `saveTiers` ghi đúng một chuỗi JSON `{ "unlocked": U, "stars": [s1, s2, s3, s4] }` (chỉ hai trường đó); `setItem` ném lỗi thì bỏ qua, không ném ra ngoài; `loadTiers` sau `saveTiers` trả lại đúng giá trị đã lưu; bản ghi cũ 3 sao đọc rồi lưu lại thì thành 4 sao với sao thứ tư 0 và ba sao đầu không đổi. | unit |
| EXP-04 | `bumpTiers(progress, tier, stars, opens)`: ở `tier` 3 đang là tầng cao nhất đã mở (`unlocked` 3) và `opens` đúng thì `unlocked` thành 4; ở tầng 4 với `unlocked` 4 thì vẫn 4 (không vượt 4); `opens` sai hay `tier` nhỏ hơn `unlocked` thì `unlocked` không đổi; `unlocked` không bao giờ giảm. Sao của `tier` nằm ở `stars[tier - 1]` (tầng 4 là chỉ số 3), chỉ tăng, không giảm, các sao khác không đổi; hàm không sửa đối tượng `progress` truyền vào. Với tầng 1, 2, 3 và `unlocked` 1–2 kết quả y như trước giai đoạn này (mở 1→2, 2→3). | unit |

### Science Quiz tầng 4 "Expert"

Cấu trúc `content/science.json` giữ nguyên: `{ "<topic>": { "1": […], "2": […], "3": […], "4": […] } }`, mỗi câu
`{ id, question, choices, answer, explanation }`. Tầng 4 hướng kiến thức lớp 8–9 (ví dụ: bảo toàn khối lượng và phản ứng hóa
học, pH, định luật Ohm và mạch nối tiếp/song song, bảo toàn năng lượng, phản xạ và hệ miễn dịch, di truyền cơ bản và chọn lọc
tự nhiên, kiến tạo mảng, pha Mặt Trăng, năm ánh sáng), thiên về suy luận và ứng dụng ("What would happen if …", "Which result
shows …", tính toán đơn giản bằng số nguyên) hơn là nhớ định nghĩa.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| EXP-05 | `content/science.json` mỗi chủ đề (`life`, `matter`, `earth_space`, `body`, `energy`) có thêm khóa `"4"` với ít nhất 14 câu (tổng tầng 4 ít nhất 70; tổng cả file ít nhất 250). Mỗi câu tầng 4 đúng ràng buộc của SCI-01: `id` khớp `^[a-z0-9_]{1,40}$`, `question` 1–120 ký tự, `choices` 3 hoặc 4 chuỗi 1–50 ký tự, `answer` là số nguyên nằm trong `choices`, `explanation` 1–140 ký tự. SCI-02 và SCI-03 áp dụng cho cả tầng 4 (không `id` trùng trong cả file, không lựa chọn trùng nhau, không `http`, `www.`, `://`, `<`, `>`). | unit |
| EXP-06 | `id` của mọi câu tầng 4 bắt đầu bằng `x_` (để dễ nhận và không trùng id cũ); `question` của câu tầng 4 không trùng nhau trong cùng chủ đề và không trùng (không phân biệt hoa thường, bỏ khoảng trắng đầu cuối) với `question` nào của tầng 1–3 cùng chủ đề; `explanation` không rỗng sau khi bỏ khoảng trắng và khác `question`; không chuỗi nào có khoảng trắng thừa ở đầu hay cuối hay ký tự xuống dòng. | unit |
| EXP-07 | Chất lượng đáp án của tầng 4 (chỉ áp cho tầng 4, không áp cho nội dung cũ): (a) ít nhất 80% câu có 4 lựa chọn; (b) trong mỗi chủ đề, mỗi chỉ số 0–3 là đáp án của ít nhất một câu 4 lựa chọn và không chỉ số nào là đáp án của quá 40% (làm tròn lên) số câu 4 lựa chọn của chủ đề đó; trên toàn tầng 4, mỗi chỉ số 0–3 chiếm 15–35% số câu 4 lựa chọn; (c) lựa chọn đúng là lựa chọn dài nhất duy nhất (dài hơn mọi lựa chọn khác) ở không quá 35% số câu của toàn tầng 4 và không quá 40% (làm tròn lên) trong mỗi chủ đề; (d) trong mỗi câu, lựa chọn dài nhất không dài quá 3 lần lựa chọn ngắn nhất (đếm ký tự). | unit |
| EXP-08 | (Sửa 12/2026, MHA-08: `matter` có thêm tầng 5; tầng 5 của chủ đề khác vẫn ném lỗi.) `buildStation(topic, 4, seed)` trả đúng 10 câu khác nhau thuộc đúng chủ đề và tầng 4, `station.tier` là 4; SCI-04, SCI-05 (với seed 1–50 ít nhất 40 chuỗi câu hỏi khác nhau, có câu đổi thứ tự lựa chọn giữa hai seed), SCI-07, SCI-08, SCI-09 đúng như tầng 1–3. `buildStation` với `tier` ngoài 1–4 (0, 5, 2.5, `'4'`) ném lỗi, không trả trạm rỗng hay thiếu câu. | unit |
| EXP-09 | (Sửa 12/2026, MHA-10: `stars` 5 số là hợp lệ, 6 số trở lên là hỏng.) Science: `afterStation(progress, topic, 4, …)` ghi sao vào `stars[3]` (chỉ tăng); trạm tầng 3 có `correct` ≥ 6 khi `unlocked` của chủ đề là 3 thì `unlocked` thành 4 (cùng ngưỡng với mở tầng 3, SCI-10); `correct` ≤ 5, chơi tầng thấp hơn tầng cao nhất đã mở, hay chơi tầng 4 thì `unlocked` không vượt 4 và không giảm; chủ đề này không đổi chủ đề khác. Khóa `kl_science_<profileId>` lưu `{ <topic>: { unlocked: 1–4, stars: [s1, s2, s3, s4] } }`; `loadProgress` đọc bản ghi cũ có `stars` 3 số thành 4 số (thêm 0, giữ ba sao và `unlocked` cũ, xem EXP-01); chủ đề có bản ghi hỏng (`unlocked` ngoài 1–4, `stars` không phải 3 hay 4 số nguyên 0–3, không phải object) dùng mặc định `{ unlocked: 1, stars: [0, 0, 0, 0] }` còn các chủ đề hợp lệ khác giữ nguyên; JSON hỏng hay `getItem`/`setItem` ném lỗi thì không ném ra ngoài. | unit |
| EXP-10 | Kết quả của Science tầng 4 theo SCI-12 với `tier` 4: `skill` `science.<topic>`, `template` `science.q`, `params` `{ q, pick, ok }` với `q` là vị trí của câu trong danh sách (chủ đề, tầng 4) theo thứ tự trong file, `pick` theo thứ tự gốc của `choices`; một trạm có lượt hỏi lại vẫn chỉ tạo đúng 10 kết quả; mọi kết quả hợp lệ theo PRG-02 (đã sửa cho tầng 1–4, xem EXP-27). | unit |
| EXP-11 | Daily Challenge không đổi: câu khoa học của Daily vẫn lấy từ `bankOf(topic, 2)` (số câu tầng 2 không đổi) và với mọi seed thử (ví dụ 1–200) không câu nào của Daily có `id` bắt đầu bằng `x_` hay thuộc tầng 4; hành vi và test của DLY-xx giữ nguyên. | unit |

### Logic Lab tầng 4

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| EXP-12 | `generatePuzzle(4, seed)` trả `{ tier: 4, seed, people, categories, clues, solution }` với 4 người, 3 loại thuộc tính (`key` khác nhau lấy từ `POOLS`, mỗi loại đúng 4 giá trị khác nhau lấy từ đúng loại đó) và 10–13 manh mối; `solution[c]` là hoán vị của `0..3` với mỗi loại `c`. Các ràng buộc còn lại của LGL-02 (người khác nhau lấy từ `NAMES`) đúng như cũ. Tầng 1, 2, 3 không đổi (cùng `(tier, seed)` ra đúng câu đố như trước giai đoạn này: không đổi chữ manh mối hay đáp án). `tier` ngoài 1–4 hay `seed` không phải số nguyên dương thì ném lỗi (LGL-03 mở rộng lên 4). | unit |
| EXP-13 | Tầng 4: cùng `(tier, seed)` thì cùng kết quả (so sánh sâu); với seed 1–50 có ít nhất 40 câu đố khác nhau; với mỗi seed 1–100 `solve(puzzle)` trả đúng 1 lời giải và bằng `puzzle.solution`, và cả 100 bộ giải trong dưới 20 giây (13824 cách gán mỗi bộ); mọi manh mối đúng với đáp án và không hai manh mối giống `text` (LGL-06); manh mối là câu tiếng Anh theo mẫu LGL-07 (kiểu `direct`, `negative`, `cross`) và có ít nhất 3 manh mối `cross`; không có manh mối nào thuộc kiểu khác. | unit |
| EXP-14 | Logic: `afterPuzzle(progress, 3, …)` giải xong không gợi ý khi `unlocked` 3 thì `unlocked` thành 4 (tối đa 4); có gợi ý, xem đáp án, hay chơi tầng thấp hơn tầng đã mở thì không mở thêm; sao tầng 4 ở `stars[3]`, chỉ tăng. Khóa `kl_logic_<profileId>` lưu `{ unlocked: 1–4, stars: [s1, s2, s3, s4] }` đọc/ghi/chịu lỗi theo EXP-01..EXP-03 (bản cũ 3 sao đọc được). `toAttempt` của ván tầng 4: `template` `logic.t4`, `tier` 4, `skill` `logic.deduction`, `params` `{ s, checks, hint }` như LGL-15, hợp lệ theo PRG-02. | unit |

### Code Quest tầng 4

Tầng 4 giữ lưới 7×7 như tầng 3 (để 49 ô vẫn ≥ 44 px trên màn 360 px, CQ-25); độ khó đến từ chương trình dài hơn, `repeat`
lồng tới ba cấp, `if` lồng nhau và đặt trong `repeat`, nhiều tường hơn.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| EXP-15 | `generateProgram(4, seed)` trả `{ tier: 4, seed, size, walls, start, program }` với `size` 7; 5–8 tường (ô `{ x, y }` khác nhau trong lưới); `start` nằm trong lưới, không phải tường, `dir` thuộc `N`, `E`, `S`, `W`; tổng số lệnh (đếm mọi nút, kể cả `repeat` và `if`) là 10–22. `tier` ngoài 1–4 hay `seed` không phải số nguyên dương thì ném lỗi. Tầng 1–3 không đổi: cùng `(tier, seed)` ra đúng chương trình như trước giai đoạn này; tầng 3 vẫn không có `if` lồng trong `if`. | unit |
| EXP-16 | Chương trình tầng 4 chỉ dùng các nút `{ op: 'move' }`, `{ op: 'left' }`, `{ op: 'right' }`, `{ op: 'repeat', n, body }` (`n` 2–4), `{ op: 'if', then, else }`, mọi khối con không rỗng; số `repeat` lồng nhau trên một nhánh tối đa 3 (kể cả khi có `if` xen giữa); số `if` lồng nhau trên một nhánh tối đa 2. Mỗi chương trình có ít nhất một `repeat`, ít nhất một `if`, và ít nhất một khối điều khiển (`repeat` hay `if`) nằm bên trong một khối điều khiển khác (ví dụ `repeat` trong `repeat`, `if` trong `repeat`); với seed 1–50, ít nhất 10 chương trình có `repeat` lồng ba cấp hoặc `if` lồng trong `if`. | unit |
| EXP-17 | Trình thông dịch chạy đúng khối lồng sâu: với chương trình dựng tay có `repeat` ba cấp, và `if` lồng trong `if` bên trong `repeat`, `run` trả `final`, `path` (có `steps + 1` phần tử) và `steps` khớp kết quả tính tay trong test, điều kiện `if wall ahead` được tính lại mỗi lần chạy (CQ-08); `renderProgram` thụt lề 2 khoảng trắng mỗi cấp tới ít nhất 5 cấp, mỗi `}` ngang hàng với dòng mở khối của nó; vượt 500 bước vẫn dừng với `capped: true` (CQ-09). | unit |
| EXP-18 | Với mỗi seed 1–200 của tầng 4: cùng `(tier, seed)` cho cùng kết quả (so sánh sâu); `run` cho ô cuối khác ô xuất phát, ô cuối không phải tường, số bước không quá 200 và `capped` false; với seed 1–50 có ít nhất 40 chương trình khác nhau (so sánh JSON). | unit |
| EXP-19 | Code: `start(4, base)` dựng 5 câu bằng `generateProgram(4, sessionSeeds(base)[n - 1])`; `afterSession(progress, 3, …)` với `correct` ≥ 3 khi `unlocked` 3 thì `unlocked` thành 4 (tối đa 4), `correct` ≤ 2 hay chơi tầng thấp hơn thì không đổi; sao tầng 4 ở `stars[3]`, chỉ tăng; `kl_code_<profileId>` lưu `{ unlocked: 1–4, stars: [s1, s2, s3, s4] }` đọc/ghi/chịu lỗi theo EXP-01..EXP-03. Kết quả mỗi câu tầng 4: `tier` 4, `skill` `code.expert`, `template` `code.t4`, `params` `{ x, y, n }` với `x`, `y` 0–6, `answer` `"x,y"`, hợp lệ theo PRG-02. | unit |

### STEM Reading cấp B3

Cấp B3 là mức `3` trong `content/reading.json`: `{ "<topic>": { "1": […], "2": […], "3": […] } }`. Đoạn B3 dài và khó hơn B2: đoạn văn
dài 200–280 từ, 3–4 đoạn văn ngắn, ý tổng hợp nhiều bước, từ vựng học thuật hơn (có glossary), nội dung khoa học hợp lớp 8–9.
Mỗi chủ đề có ít nhất 4 đoạn B3 mới (20 đoạn cho 5 chủ đề). Các đoạn B1, B2 hiện có không đổi.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| EXP-20 | `content/reading.json` mỗi chủ đề có thêm mức `"3"` với ít nhất 4 đoạn (tổng mức 3 ít nhất 20); các mức `"1"`, `"2"` giữ nguyên. Mọi đoạn mức 3 thỏa RDG-01 (`id` khớp `^[a-z0-9_]{1,40}$`, `title` 1–60 ký tự), RDG-03 (đúng 4 câu, `choices` đúng 4 chuỗi không trùng, `answer` 0–3, giới hạn độ dài như cũ), RDG-04 (glossary, từ xuất hiện trong `text`), RDG-05 (`id`, `title` không trùng trong cả file, không khoảng trắng thừa), RDG-06 (không liên kết hay mã). | unit |
| EXP-21 | Mỗi đoạn mức 3: số từ (ghép các đoạn văn bằng một dấu cách, tách theo khoảng trắng) nằm trong 200–280; `text` có 3–4 đoạn văn, mỗi đoạn văn 1–700 ký tự; `glossary` có 2–4 mục; 4 câu hỏi gồm đúng một câu mỗi loại `detail`, `vocabulary`, `inference`, `reasoning`. | unit |
| EXP-22 | Chất lượng đáp án của mức 3 (chỉ áp cho mức 3): (a) trên 80 câu của 20 đoạn đầu (hay mọi câu mức 3 nếu nhiều hơn), mỗi chỉ số đáp án 0–3 chiếm 17,5–32,5% số câu; trong mỗi đoạn 4 câu không cùng một chỉ số đáp án; trong mỗi chủ đề không chỉ số nào là đáp án của quá một nửa số câu của chủ đề; (b) lựa chọn đúng là lựa chọn dài nhất duy nhất ở không quá 35% số câu mức 3; (c) trong mỗi câu, lựa chọn dài nhất không dài quá 3 lần lựa chọn ngắn nhất (đếm ký tự). | unit |
| EXP-23 | Với mọi (chủ đề, mức 3): `passagesOf(topic, 3)` trả các đoạn mức 3 theo thứ tự trong file; `pickPassage(topic, 3, seed, readIds)` và `buildSession(passage, seed)` đúng RDG-07, RDG-08, RDG-09 (cùng seed cùng kết quả, ưu tiên đoạn chưa đọc, quay vòng khi đã đọc hết 4 đoạn, hoán vị lựa chọn khớp `order`); `buildSession` của đoạn mức 3 trả `level` 3 và `p` là vị trí trong danh sách (chủ đề, mức 3); `finish`, `answer`, `next` không đổi (RDG-10, RDG-11). | unit |
| EXP-24 | Reading: làm xong một đoạn mức 2 với `correct` ≥ 3 khi mức đã mở của chủ đề đó là 2 thì mức đã mở thành 3; `correct` ≤ 2, chơi mức 1, hay chơi mức 3 thì không đổi; mức 1 mở mức 2 như cũ (RDG-12); mức đã mở không bao giờ giảm hay vượt 3; sao mức 3 ở `stars[2]`, chỉ tăng; chủ đề này không đổi chủ đề khác. Khóa `kl_reading_<profileId>` lưu `{ "topics": { "<topic>": { "unlocked": 1–3, "stars": [s1, s2, s3] } }, "read": […] }`; bản ghi cũ có `stars` hai số đọc thành ba số (thêm 0, giữ `unlocked` và hai sao cũ); chủ đề hỏng (`unlocked` ngoài 1–3, `stars` không phải 2 hay 3 số nguyên 0–3) dùng mặc định `{ unlocked: 1, stars: [0, 0, 0] }` còn chủ đề hợp lệ giữ nguyên; `read` chỉ giữ `id` có thật trong file (gồm `id` các đoạn mức 3); JSON hỏng hay `getItem`/`setItem` ném lỗi thì không ném ra ngoài. | unit |
| EXP-25 | Kết quả của đoạn mức 3 theo RDG-15: `tier` là **3** (mức đọc = giá trị `tier` của `kid_attempts`; B1 là 1, B2 là 2, B3 là 3), `skill` `reading.<topic>`, `template` `reading.<type>`, `params` `{ p, q, pick, ok }` với `p` là vị trí đoạn trong danh sách (chủ đề, mức 3); đúng 4 kết quả mỗi đoạn, hợp lệ theo PRG-02. | unit |

### Dữ liệu: migration, API, thống kê

Cột `tier` của `kid_attempts` hiện có `check (tier between 1 and 3)` (khai báo cùng cột ở `0001_init.sql`, tên ràng buộc mặc định của
Postgres là `kid_attempts_tier_check`). Ba game Expert ghi `tier` 4 nên cần migration `0007`; Reading B3 ghi `tier` 3 nên không cần
giá trị mới riêng cho Reading.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| EXP-26 | (Sửa 12/2026, LVL-01: thêm migration 0019.) (Sửa 12/2026, AUD-05: thêm migration 0018.) (Sửa 12/2026, ICO-13: thêm migration 0016.) (Sửa 12/2026, GGL-24: thêm migration 0015.) (Sửa 12/2026, MAP-11: thêm migration 0013.) (Sửa 12/2026, BTL-28: thêm migration 0012.) (Sửa 12/2026, SAV-01: thêm 0011.) (Sửa 12/2026, MHA-11: thêm 0010.) (Sửa 12/2026, xem ICO-01: sau 0007 có thể có thêm `0008_companion_icons.sql`; 0007 giữ nguyên nội dung.) `supabase/migrations/0007_expert_tier.sql` tồn tại, là file `.sql` đứng sau `0006_reading.sql`, và (bỏ chú thích `--`) chỉ gồm: `alter table public.kid_attempts drop constraint if exists kid_attempts_tier_check;` rồi `alter table public.kid_attempts add constraint kid_attempts_tier_check check (tier between 1 and 4);`. File không tắt RLS, không tạo policy, không `grant` cho `anon`, `authenticated` hay `public`, không `add/drop/alter column`, không nhắc tới `kid_profiles`, `kid_reviews` hay ràng buộc `game`, và chỉ tác động bảng `public.kid_attempts`. | unit |
| EXP-27 | (Sửa 12/2026, AUD-05: thêm `kid_access`, bảy khóa.) (Sửa 12/2026, SAV-01: sáu khóa ngoại xóa theo hồ sơ.) (Sửa 12/2026, MHA-11: bản cuối nay là `0010`, 1–5.) `0001`..`0006` không bị sửa (0001 vẫn có `check (tier between 1 and 3)` và ràng buộc `game` như cũ; 0006 vẫn đúng PRG-18; không file nào trong `0001`..`0006` chứa `between 1 and 4`). Test PRG-10 coi ràng buộc `tier` bản cuối là `0007` (`between 1 and 4`) và `0001` vẫn là bản đầu; 3 bảng vẫn bật RLS, không policy, vẫn thu hồi quyền `anon`, `authenticated`, khóa ngoại vẫn `on delete cascade`, các ràng buộc `answer`, `time_ms`, `skill` giữ nguyên. | unit |
| EXP-28 | (Sửa 12/2026, MHA-11: `tier` 5 được nhận, 6 trở lên bị từ chối.) `POST /api/attempts` (PRG-02 sửa): `tier` nguyên 1–4 được nhận và ghi (kết quả `tier` 4 của `science`, `logic`, `code` trả 200 và Supabase nhận dòng có `tier` 4; kết quả `reading` với `tier` 3 trả 200); `tier` là 0, 5, −1, 2.5, `"4"`, `null`, thiếu hay `true` thì trả 400 và không gọi Supabase; mọi quy tắc khác của PRG-02 (độ dài `answer`, `params` ≤ 8 khóa, `game` hợp lệ …) và lô lỗi một dòng thì cả lô 400 giữ nguyên. Lô chỉ có kết quả `science`, `logic`, `code` hay `reading` ở tầng 4 hay B3 không có request nào tới `kid_reviews` (PRG-11); Supabase lỗi thì 502 với thông báo chung (PRG-09). | unit |
| EXP-29 | Thống kê không vỡ: `GET /api/stats` vẫn chỉ chọn ba cột `game`, `correct`, `created_at` của `kid_attempts` (không đọc `tier`), nên khi Supabase trả dòng của `science`, `logic`, `code`, `reading` ở tầng 4 hay B3 thì được tính vào ngày và game tương ứng như mọi dòng khác, trả 200 với đúng cấu trúc STA-xx hiện có, không lỗi và không đổi số liệu của các dòng tầng 1–3. | unit |

### Giao diện

Quy ước chung: nút chọn tầng giữ kiểu hiện có (Science: "Easy", "Medium", "Hard", thêm "Expert"; Logic: "Tier 1"…, thêm "Tier 4 · Expert";
Code: "Tier 1 · Basic"…, thêm "Tier 4 · Expert"; Reading: "B1", "B2", thêm "B3"). Được thêm chữ phụ "達人" bên trong nút Expert nhưng tên
truy cập phải **bắt đầu** bằng chữ đã nêu. Tầng chưa mở: `disabled` và ghi "Locked" (không hiện sao). Không tạo `data-testid` mới ngoài
những cái đã có; test tìm nút theo tên.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| EXP-30 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) `/science` (đã đăng nhập) mỗi chủ đề (`data-testid="topic-<id>"`) hiện 4 nút "Easy", "Medium", "Hard", "Expert" kèm "<S> star(s)"; "Expert" `disabled` và ghi "Locked" cho tới khi tầng 4 của chủ đề mở (mở khi trạm Hard của chủ đề đó đạt ≥ 6 đúng lúc Hard là tầng cao nhất đã mở); kết thúc trạm đó hiện "Expert unlocked"; sau đó "Expert" bấm được và bắt đầu một trạm tầng 4 với seed ngẫu nhiên. Trạm Expert hiện đủ các phần tử của SCI-15..SCI-20 (câu hỏi N of 10, hỏi lại câu sai, 50:50, Read aloud, "Next", kết quả "<C> of 10 correct" và "<S> stars") và tiêu đề trạm ghi tên tầng "Expert". | e2e |
| EXP-31 | `/science?topic=<topic>&tier=4&seed=<số nguyên dương>` (ví dụ `/science?topic=life&tier=4&seed=7`) bỏ qua màn chọn và chơi `buildStation(topic, 4, seed)`, kể cả khi tầng 4 chưa mở, rồi cập nhật tiến độ theo EXP-09; `tier` là 0, 5, `abc`, `04` hay để trống, hoặc `topic` không hợp lệ thì hiện màn chọn chủ đề; `seed` thiếu hay sai thì ngẫu nhiên. | e2e |
| EXP-32 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) `/logic` hiện 4 nút "Tier 1", "Tier 2", "Tier 3", "Tier 4 · Expert" kèm sao; "Tier 4 · Expert" `disabled` và "Locked" cho tới khi mở (giải tầng 3 không gợi ý khi tầng 3 là tầng cao nhất đã mở); kết thúc câu đố đó hiện "Tier 4 unlocked". `/logic?tier=4&seed=<số nguyên dương>` chơi `generatePuzzle(4, seed)` kể cả khi chưa mở; `tier=5` hay `tier=0` hiện màn chọn tầng. Lưới tầng 4 có 4 người × 3 loại: mỗi ô là `role="group"` tên "<Tên>, <loại>" như LGL-18 (12 ô), "Check" chỉ bấm được khi đủ 12 ô, thông báo "Not yet — N of 12 correct". | e2e |
| EXP-33 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) `/code` hiện 4 nút "Tier 1 · Basic", "Tier 2 · Loop", "Tier 3 · Condition", "Tier 4 · Expert" kèm sao; "Tier 4 · Expert" `disabled` và "Locked" cho tới khi mở (phiên tầng 3 ≥ 3 câu đúng khi tầng 3 là tầng cao nhất đã mở); phiên đó kết thúc hiện "Tier 4 unlocked". `/code?tier=4&seed=<số nguyên dương>` chơi phiên tầng 4 kể cả khi chưa mở; `tier=5` hiện màn chọn tầng. Màn câu hỏi tầng 4 hiện dòng khái niệm "Expert · 達人" (CQ-18 thêm tầng 4), chương trình nhiều dòng có thụt lề trong `code-program` đúng `renderProgram`, lưới 7×7, và Check/Step/Next/Trace hoạt động như CQ-19..CQ-22. | e2e |
| EXP-34 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) `/reading` mỗi chủ đề (`data-testid="topic-<id>"`) hiện 3 nút "B1", "B2", "B3" kèm sao; "B3" `disabled` và "Locked" cho tới khi mở (đoạn B2 đạt ≥ 3 câu đúng khi B2 là mức cao nhất đã mở của chủ đề); kết thúc đoạn đó hiện "B3 unlocked" (đoạn B1 mở B2 vẫn hiện "B2 unlocked"). `/reading?topic=<topic>&level=3&seed=<số nguyên dương>[&passage=<id>]` chơi đoạn mức 3 theo RDG-17, RDG-18 (`passage` chỉ được nhận nếu thuộc (chủ đề, mức 3)); `level=4` hay `level=0` hiện màn chọn chủ đề. Màn đọc B3 hiện tên mức "B3", các đoạn văn và "Words" như RDG-19, vẫn đủ RDG-20..RDG-23 (nút "Next passage" chọn đoạn B3 kế). | e2e |
| EXP-35 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) Hồ sơ cũ và dữ liệu bị sửa trên máy: đặt trước vào `localStorage` bản ghi cũ (Science `{ life: { unlocked: 3, stars: [3, 2, 1] } }`, Logic và Code `{ unlocked: 3, stars: [3, 2, 1] }`, Reading `{ topics: { space: { unlocked: 2, stars: [3, 1] } }, read: [] }`) thì màn chọn hiện đúng sao đã có ("3 stars", "2 stars", "1 star" ở các tầng đã mở), các tầng 1–3 (Reading B1–B2) mở như trước, và Expert (B3) vẫn "Locked"; chơi lại tầng cao nhất đã mở và đạt ngưỡng thì mở Expert (B3) mà các sao cũ không mất. Với bản ghi bị sửa bậy (không phải JSON, `unlocked` 99, `stars` 5 phần tử, sao −1) trang vẫn hiện bình thường: tầng hỏng về mặc định (chỉ tầng 1 mở, 0 sao), không lỗi console, không trang trắng. | e2e |
| EXP-36 | Trên khung nhìn điện thoại rộng 360 px, không có cuộn ngang ở: màn chọn của cả bốn game (với bốn nút tầng Science/Logic/Code và ba nút B1–B3 của Reading), màn câu đố Logic tầng 4 (4 người × 3 loại), màn Code tầng 4 (lưới 7×7), màn đọc và màn câu hỏi Reading B3. Mọi nút tầng (kể cả "Locked") cao rộng ít nhất 44 px; mỗi nút giá trị, "Check", "Hint", "Show answer" của Logic tầng 4, mỗi ô lưới, "Check", "Step", "Next" của Code tầng 4, mỗi lựa chọn và nút "Start questions", "Next", "Read aloud", "Mute", "Hide text" của Reading B3, mỗi lựa chọn, "Next", "50:50" của Science tầng 4 cao rộng ít nhất 44 px; chữ đoạn văn, câu hỏi và lựa chọn của Reading B3 cỡ chữ tính toán ít nhất 18 px (RDG-26). | e2e |
| EXP-37 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) Không có lỗi trợ năng mức serious/critical theo axe, trên cả desktop và điện thoại, ở: màn chọn của cả bốn game khi Expert (B3) đang "Locked" và khi đã mở; màn câu hỏi/câu đố/chương trình tầng 4 (Reading B3: màn đọc và màn câu hỏi); màn sau khi trả lời; màn kết thúc. Ba game Expert và Reading B3 không gọi request nào ngoài `/api/*` của Kids Lab và không có liên kết ra trang ngoài (SCI-21, LGL-22, CQ-24, RDG-25 mở rộng). Nút Expert (B3) khóa không chỉ dựa vào màu: có `disabled` và chữ "Locked". | e2e |
| EXP-38 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) Nhân vật và màn chúc mừng vẫn chạy: khi xong một trạm Science tầng 4, một câu đố Logic tầng 4, một phiên Code tầng 4 hay một đoạn Reading B3 thì có `data-testid="celebration"` đúng như CMP-18 (nhân vật của game biểu cảm `cheer`, "<điểm> points", "Stars: <S>"), điểm theo CMP-13 (`correct * 10`, không đổi công thức), `{ correct, total, stars }` đúng CMP-14 (`stars` 0–3); phần tử kết quả cũ (`science-result`, `logic-result`, `code-result`, `reading-result`) vẫn có đúng chữ và nút (CMP-19), kể cả dòng "Expert unlocked"/"Tier 4 unlocked"/"B3 unlocked"; nhân vật (Companion) hiện ở màn câu hỏi tầng 4 như các tầng khác. | e2e |
| EXP-39 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) Trên `/science`, `/logic`, `/code` ở tầng 4 và `/reading` ở B3, kết quả gửi qua hàng đợi tới `POST /api/attempts` đúng số lượng như tầng khác (Science 10 kết quả mỗi trạm kể cả khi có lượt hỏi lại, Logic 1 mỗi câu đố, Code 5 mỗi phiên, Reading 4 mỗi đoạn); body chỉ có các trường của SCI-12, LGL-15, CQ-15, RDG-15; `tier` là 4 (Science, Logic, Code) hay 3 (Reading B3); body không chứa mã hồ sơ, tên người trong câu đố, `title`, đoạn văn, `question`, `choices`, `explanation`, manh mối hay chữ chương trình. | e2e |
| EXP-40 | Trang My Progress (`/progress`) không vỡ khi `/api/stats` (giả lập bằng `page.route`) trả số liệu có ngày chơi `science`, `logic`, `code`, `reading` mà người dùng vừa chơi tầng 4 hay B3: trang hiện biểu đồ/số liệu như STA-xx, không lỗi console, không có lỗi axe mức serious/critical, trên desktop và điện thoại (360 px không cuộn ngang). | e2e |
| EXP-41 | (Sửa 12/2026, SAV-17: tiến độ nay lưu ở máy chủ.) (Sửa 12/2026, MHA-11: mức ghi trong kết quả nay là 1–5.) Trang bố mẹ `/parents` (HUB-14 sửa): nói rằng Science Quiz, Logic Lab và Code Quest có tầng Expert, STEM Reading có mức B3; mức ghi trong kết quả của mỗi bài nay là 1–4 (cụm "tầng Expert" và "B3" có trong trang); nói tầng đã mở, số sao và đoạn đã đọc được lưu trên máy chủ; vẫn không ghi nội dung câu hỏi hay đoạn văn. | e2e |
| EXP-42 | (Sửa 12/2026, MAP-09: thêm `science-elementary.json`.) (Sửa 12/2026: thêm `science-5.json`, `spelling-2.json`, `memory-concepts.json`.) Không đổi bề mặt dữ liệu cá nhân: `localStorage` chỉ có các khóa đã có (`kl_science_`, `kl_logic_`, `kl_code_`, `kl_reading_` kèm mã hồ sơ; sửa 12/2026: game Quái Vật Tiếng Việt thêm `kl_spelling_` có biệt danh dũng sĩ do bé đặt, xem QVT-13, QVT-22), giá trị chỉ số, khóa chủ đề cố định và (Reading) mảng `id` đoạn văn; không thêm tên bé, mã gia đình hay PIN. Thư mục `content/` vẫn chỉ có `memory.json`, `science.json`, `reading.json` (sửa 12/2026: thêm `spelling.json` của Quái Vật Tiếng Việt, xem `quai-vat.md`); SEC-09, SEC-12 quét cả phần mới (không `http`, `www.`, `://`, `<`, `>`); `lib/game/tiers.ts` và các file `lib/game/*` không import từ `lib/server/` và không nhắc biến môi trường bí mật (SEC-06, SEC-07); `.env.example` và `wrangler.jsonc` không đổi. | unit |

### Tiêu chí cũ được sửa (bảng cho test-writer)

Các mã cũ không đổi số; wording gốc được sửa như dưới đây. Mỗi dòng cũ trong file spec gốc có chú thích "Sửa ở giai đoạn Expert" trỏ tới đây. Test cũ
nào kiểm đúng các điều này phải sửa theo (sửa spec trước, rồi test; không nới lỏng nơi khác):

| Mã cũ | Thay đổi |
|---|---|
| SCI-01, SCI-05, SCI-10, SCI-11, SCI-13, SCI-14 | 4 tầng; tầng 4 theo EXP-05..EXP-09, EXP-30, EXP-31 (tối đa 4; `stars` 4 số; `tier` 1–4; 4 nút) |
| LGL-02, LGL-03, LGL-04, LGL-07, LGL-13, LGL-14, LGL-16, LGL-17, LGL-21, LGL-23 | thêm tầng 4 (EXP-12..EXP-14, EXP-32, EXP-36): `tier` 1–4, tối đa 4, `stars` 4 số, 4 nút |
| CQ-01, CQ-02, CQ-04, CQ-13, CQ-14, CQ-15, CQ-16, CQ-17, CQ-18, CQ-25 | thêm tầng 4 (EXP-15..EXP-19, EXP-33, EXP-36): `tier` 1–4, `skill` `code.expert`, `template` `code.t4`, dòng khái niệm "Expert · 達人", 4 nút |
| RDG-01, RDG-02, RDG-12, RDG-13, RDG-15, RDG-16, RDG-17, RDG-23 | thêm mức 3 (EXP-20..EXP-25, EXP-34): mức 1–3, `stars` 3 số, `tier` 1–3, 3 nút, "B3 unlocked" |
| PRG-02, PRG-10, PRG-17, PRG-19 | `tier` 1–4 (EXP-28); ràng buộc `tier` bản cuối ở `0007` (EXP-27); `template` `logic.t1`..`logic.t4`, `code.t1`..`code.t4`, `skill` `code.expert`; Reading `tier` 1–3 |
| SEC-11, SEC-13 | `unlocked` 1–4 và `stars` bốn số (Logic, Code); `unlocked` 1–3 và `stars` ba số (Reading) |
| (hub.md) HUB-14 | mức B1, B2 hoặc B3 (EXP-41) |
| Test hiện có cần chỉnh | mọi test khẳng định `freshTiers`/`loadProgress` trả `stars` ba số hay `unlocked` tối đa 3 (tiers, LGL-14, CQ-14, SCI-10/11, RDG-12/13) và test PRG-10 kiểm `check (tier between 1 and 3)` ở bản cuối |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài, không `content/*.json` mới. Nội dung mới là dữ liệu tĩnh
  trong repo, không có liên kết hay HTML (SEC-09, SEC-12, EXP-05, EXP-20, EXP-42). Chương trình Code Quest vẫn chỉ là chữ hiển thị,
  chạy trên cấu trúc dữ liệu, không `eval`/`Function`.
- Dữ liệu ghi lên Supabase: vẫn các dòng `kid_attempts` như từng game, chỉ khác `tier` được phép là 4 (EXP-28). Không cột mới,
  không dữ liệu cá nhân mới: không IP, không User-Agent, không email, không chữ tự do (PRG-04). Mã hồ sơ lấy từ cookie phía máy chủ
  (PRG-01); từng kết quả không chứa mã hồ sơ hay nội dung bài (EXP-39). Kết quả bị xóa cùng hồ sơ (PRG-10).
- Migration `0007` chỉ nới ràng buộc `tier` của một bảng: RLS vẫn bật, vẫn không có policy, quyền của `anon` và `authenticated` vẫn bị
  thu hồi, `SUPABASE_SECRET_KEY` vẫn chỉ dùng trong `lib/server/` (EXP-26, EXP-27, EXP-42). Chỉ route handler `lib/server/progress.ts`
  (kiểm `tier` 1–4 bằng zod, EXP-28) ghi vào bảng.
- `localStorage` chỉ giữ tầng đã mở, sao (và `id` đoạn đã đọc ở Reading) theo hồ sơ, không có tên bé (SEC-10, SEC-11, SEC-13 đã sửa).
  Bản ghi tầng chỉ là hiển thị phía trình duyệt: sửa tay để mở Expert chỉ mở cho chính máy đó (URL `?tier=4` đã vào được tầng chưa mở ở mọi game),
  không có tác động tới máy chủ hay dữ liệu bé khác; không phải lỗ hổng, nhưng bản ghi hỏng phải dùng mặc định chứ không làm vỡ trang (EXP-02, EXP-35).
- `p` (Reading) và `q` (Science) là vị trí trong danh sách (RDG, SCI-12): nội dung mới chỉ được **thêm vào cuối** danh sách của
  (chủ đề, tầng/mức); mức 3 của Reading và tầng 4 của Science là danh sách mới nên không ảnh hưởng dữ liệu cũ. Sửa thứ tự trong danh sách cũ
  là rủi ro dữ liệu.

## Quyết định đã chốt

- Tên tầng: Science "Expert" (có chữ phụ 達人 được phép); Logic và Code "Tier 4 · Expert"; Reading "B3". Dòng khái niệm của Code tầng 4 là
  "Expert · 達人" (thuật ngữ Nhật thứ ba ngoài 繰り返し và 条件分岐; CQ "Ngoài phạm vi" được hiểu là cho phép thêm đúng chữ này).
- Mở Expert: cùng luật mở tầng 3 của từng game (Science ≥ 6 đúng, Logic giải không gợi ý, Code ≥ 3 đúng, Reading B2 ≥ 3 đúng), chỉ khi đang chơi đúng
  tầng cao nhất đã mở. **Không tự động mở Expert cho hồ sơ cũ** dù đã có sao tầng 3: bé chơi lại tầng cao nhất đã mở một lần đạt ngưỡng là mở
  (hồ sơ cũ có `unlocked` 3 giữ nguyên, sao không mất). Lý do: không đoán điều kiện từ sao (mỗi game tính sao khác nhau), tránh mở nhầm.
- `lib/game/tiers.ts`: giữ API, đổi `Tier` thành 1–4 và `stars` thành bốn số; `loadTiers` chấp nhận `stars` 3 hoặc 4 số (đệm 0), mọi chỗ khác
  hỏng thì mặc định cả bản ghi (đúng hành vi cũ). Chỉ Logic Lab và Code Quest dùng; Science và Reading có bộ đọc riêng nhưng cùng quy tắc đệm.
  Memory Match (`MemTier`) không đổi.
- Reading B3 ghi `tier` 3 vào `kid_attempts` (mức đọc = `tier`, như B1→1, B2→2): không cần giá trị mới. Phân biệt với tầng 3 của game khác bằng cột `game`.
  Thống kê hiện không đọc `tier` (EXP-29).
- Migration: `0007_expert_tier.sql` theo mẫu `0006` (drop constraint if exists rồi add), chỉ đổi `kid_attempts_tier_check` thành `between 1 and 4`; zod trong
  `lib/server/progress.ts` đổi `.max(3)` thành `.max(4)` (EXP-28). **Phải chạy `0007` trên Supabase trước khi merge**, vì Cloudflare tự deploy khi merge; chưa chạy
  thì kết quả tầng 4 bị từ chối bởi cơ sở dữ liệu, API trả 502 và hàng đợi trên máy giữ lại gửi sau.
- Logic tầng 4 là 4 người × 3 loại thuộc tính, 10–13 manh mối, ít nhất 3 `cross`, không thêm kiểu manh mối; chọn 4×3 thay vì 5×2 vì cần suy luận chéo giữa ba loại
  và vẫn duyệt hết được (13824 cách gán). Số manh mối được đặt rộng để bộ sinh đủ chỗ chứng minh duy nhất.
- Code tầng 4: lưới vẫn 7×7 (để vừa 360 px với ô ≥ 44 px), không có lệnh mới (không có biến); độ khó = 10–22 lệnh, 5–8 tường, `repeat` lồng 3 cấp, `if` lồng 2 cấp, tới 200 bước.
  Biến và vòng lặp có điều kiện để dành cho giai đoạn sau nếu phụ huynh muốn.
- Science tầng 4: kho tối thiểu 14 câu mỗi chủ đề (trạm 10 câu trong 14, đủ biến thể nhờ xáo thứ tự câu và lựa chọn); khuyến nghị 15 câu. Giới hạn độ dài giữ như SCI-01 để UI không đổi.
  `id` bắt đầu `x_`. Ngưỡng cân bằng và lộ đáp án (EXP-07, EXP-22) chỉ áp cho nội dung mới, không áp ngược cho nội dung cũ.
- Reading B3: 4 đoạn mỗi chủ đề, 200–280 từ, đúng một câu mỗi loại; giữ giới hạn độ dài câu hỏi và lựa chọn của RDG-03 để UI không đổi.
- Daily Challenge, Memory Match, Math Dojo không đổi trong pull request này.

## Câu hỏi còn mở

- Số đoạn B3 mỗi chủ đề (4) và số câu Science tầng 4 mỗi chủ đề (14) là mức tối thiểu; phụ huynh có muốn nhiều hơn (kho lớn hơn thì ít lặp) thì nâng ngưỡng ở EXP-05, EXP-20.
- Có muốn thêm biến hoặc vòng lặp có điều kiện cho Code Quest Expert không (cần lệnh mới, đổi `renderProgram`, trace và CQ-xx): hiện để ngoài phạm vi.
- Có muốn Daily Challenge lấy thêm câu tầng 4 cho bé đã mở Expert không (hiện không).
- Nếu tên ràng buộc `tier` trên Supabase thật khác `kid_attempts_tier_check` (ví dụ bảng được tạo tay) thì `drop constraint if exists` không gỡ được ràng buộc cũ; người
  chạy migration kiểm tra bằng truy vấn tên ràng buộc trước khi merge (ghi trong mô tả pull request).

## Quy ước cho test

- Query: `/science?topic=<topic>&tier=<1-4>&seed=<n>`, `/logic?tier=<1-4>&seed=<n>`, `/code?tier=<1-4>&seed=<n>`,
  `/reading?topic=<topic>&level=<1-3>&seed=<n>[&passage=<id>]`.
- Khóa tiến độ giữ nguyên: `kl_science_<profileId>`, `kl_logic_<profileId>`, `kl_code_<profileId>`, `kl_reading_<profileId>`; hàng đợi `kl_queue_<profileId>`.
- Hàm giữ nguyên tên: `lib/game/tiers.ts` (`freshTiers`, `loadTiers`, `saveTiers`, `bumpTiers`); `buildStation`, `bankOf`, `afterStation`, `loadProgress` (science);
  `generatePuzzle`, `solve`, `afterPuzzle`, `toAttempt` (logic); `generateProgram`, `run`, `renderProgram`, `start`, `afterSession`, `toAttempts` (code);
  `passagesOf`, `pickPassage`, `buildSession`, `afterSession`, `loadProgress`, `toAttempts` (reading). Kiểu `SciTier` thành 1–4, `Level` thành 1–3, `Tier` (tiers.ts) thành 1–4.
- Nút tìm theo tên truy cập: "Expert" (Science), "Tier 4 · Expert" (Logic, Code), "B3" (Reading); trạng thái khóa là `disabled` kèm chữ "Locked". Thông báo mở:
  "Expert unlocked", "Tier 4 unlocked", "B3 unlocked".
- Test e2e đặt tiến độ cũ bằng `page.addInitScript` ghi `localStorage` trước khi tải trang; chuẩn bị đáp án đúng bằng cách gọi hàm sinh hoặc đọc `content/*.json` trong Node
  như các test hiện có (không phụ thuộc chữ cụ thể của câu nào).
- Test migration quét SQL theo kiểu `tests/unit/data-protection.test.js` (PRG-13..PRG-18): bỏ chú thích `--` rồi kiểm câu lệnh, chỉ bảng `public.kid_attempts`, không
  `create policy`, không `grant ... to anon|authenticated|public`, không `add|drop|alter column`.
- Khối lượng nội dung tối thiểu cho người soạn: Science 70 câu (5 × 14), Reading 20 đoạn (5 × 4) ≈ 4.000–5.600 từ, 80 câu hỏi, 40–80 mục glossary.
