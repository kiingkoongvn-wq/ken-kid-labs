# Spec: Quái Vật Tiếng Việt, game chính tả tiếng Việt

- **Mã tiền tố:** `QVT`
- **Trạng thái:** nháp (bản đầu: màn hình theo mockup, chơi trên máy)
- **File liên quan:** `content/spelling.json`, `lib/game/spelling.ts`, `components/SpellingMonsters.tsx`,
  `components/spelling/art.tsx`, `app/quai-vat/page.tsx`, `components/Home.tsx`, `app/parents/page.tsx`
- **Nguồn:** kịch bản "Quái Vật Tiếng Việt" (Claude Doc) và mockup canvas (6 màn máy tính bảng, 5 màn điện thoại 390 x 844)

## Mục tiêu

Dũng sĩ nhí cầm Bút Thần đánh 10 quái vật chính tả. Mỗi quái vật là một loại lỗi hay gặp (l/n, s/x, ch/tr, i/y, an/ang,
at/ac, d/gi/r, ưu/ươu, dấu hỏi/ngã, trùm cuối tổng hợp). Chọn chữ viết đúng thì quái mất máu, chọn sai thì dũng sĩ mất
một trái tim, Sẻ Dấu giải thích một câu ngắn và từ sai được hỏi lại sau hai câu. Giao diện bằng tiếng Việt (ngoại lệ có chủ
đích với quy ước "giao diện của bé bằng tiếng Anh", vì đây là game tiếng Việt).

## Ngoài phạm vi (làm sau)

- ~~Ghi kết quả lên Supabase~~ (Sửa 12/2026: tiến độ và từng câu trả lời được lưu trên Supabase, xem QVT-24..27).
  Báo cáo riêng cho bố mẹ ở `/admin` (từ bé hay sai, biểu đồ theo ngày có cột Quái Vật) vẫn làm sau.
- Tự điều chỉnh cấp độ, đồng hồ, thưởng tốc độ, ~~âm thanh~~ (Sửa 12/2026: đã có, xem SND-09), dạng Nghe và chọn, quái vật thưởng (mục 11 kịch bản),
  quái vật nói câu đùa khi bấm trên bản đồ, quái vật ngủ gật khi bé nghĩ lâu.
- Thêm câu hỏi qua trang admin hay lưu câu hỏi trên Supabase: câu hỏi chỉ viết trong repo (`content/spelling.json`), dựng sẵn lúc build.

## Tiêu chí chấp nhận

### Nội dung

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-01 | (Sửa 12/2026, MHA-22: 10 quái này là mùa 1; mùa 2 ở `spelling-2.json`.) `content/spelling.json` có đúng 10 quái vật theo thứ tự chương 1–10 với mã `nong-noc`, `sau-xu`, `tre-chanh`, `tai-tay`, `ma-lang`, `hac-hat`, `rua-ba-dau`, `huou-cuu`, `rong-hai-dau`, `phu-thuy`; mỗi con có `land`, `name`, `short`, `error`, `taunt`, `lose`, `hit`, `miss`, `tip` không rỗng. Quái 1–9 có ít nhất 6 câu `pick` và ít nhất 1 câu `find`; `phu-thuy` có ít nhất 5 câu `sentence`. | unit |
| QVT-02 | Mọi câu hỏi có `id` không trùng và `why` 1–120 ký tự. Câu `pick`: 2–3 lựa chọn khác nhau, `answer` nằm trong lựa chọn, `text` có đúng một `___`. Câu `find`: `wrong` là đúng một từ trong `text` (bỏ dấu câu), `answer` khác `wrong`. Câu `sentence`: 3 câu khác nhau, `answer` là một trong số đó. Mọi chuỗi ở dạng Unicode NFC, không chứa `http`, `://`, `<`, `>`. | unit |
| QVT-03 | Không lựa chọn nào là cặp mà cả hai cách viết đều được chấp nhận (`kĩ`/`kỹ`, `lí`/`lý`, `mĩ`/`mỹ`, `kí`/`ký`, `sĩ`/`sỹ`). | unit |

### Trận đấu (`lib/game/spelling.ts`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-04 | `newBattle(monster, seed)` cho dũng sĩ 5 tim, quái thường 5 máu, câu đầu lấy từ ngân hàng của quái đó. Cùng quái và seed thì cùng dãy câu và cùng thứ tự lựa chọn; với seed 1–40 đáp án đúng của câu đầu nằm ở hơn một vị trí. | unit |
| QVT-05 | Chọn đúng thì quái mất 1 máu và chuỗi đúng tăng 1; khi chuỗi đạt 3, 6, 9… thì tung Đòn Bút Thần: quái mất 2 máu lần đó. Máu không xuống dưới 0; máu về 0 thì trận thắng (`won`). | unit |
| QVT-06 | Khi chuỗi đúng đạt 5, 10… thì nhận Khiên Chữ (tối đa 1). Chọn sai khi có khiên thì mất khiên, không mất tim; chuỗi đúng về 0. | unit |
| QVT-07 | Chọn sai (không có khiên) thì mất 1 tim, chuỗi về 0, câu đó được ghi vào danh sách chữ vừa trượt (kèm lựa chọn sai), và câu đó được hỏi lại đúng sau 2 câu khác. | unit |
| QVT-08 | Hết tim thì trận chuyển sang nghỉ (`rest`); `rest()` hồi đủ 5 tim và giữ nguyên máu quái đã mất; số tim đã mất vẫn được tính cho số sao. | unit |
| QVT-09 | Kính Lúp dùng được 1 lần mỗi trận: bỏ một lựa chọn sai của câu `pick` hoặc `sentence`; không dùng cho câu `find`; lần thứ hai không đổi gì. Bình Tim (nếu có) hồi 1 tim, tối đa 5. | unit |
| QVT-10 | (Sửa 12/2026, MHA-25: chỉ câu của mùa 1.) Trùm `phu-thuy` có 15 máu (3 thanh × 5). Khi máu > 10 hỏi câu `pick` của chương 1–9, ưu tiên câu bé từng trượt; khi máu 6–10 hỏi câu `find` của chương 1–9; khi máu ≤ 5 hỏi câu `sentence`. | unit |
| QVT-11 | Số sao: không mất tim được 3 sao, mất 1–2 tim được 2 sao, mất từ 3 tim được 1 sao. | unit |
| QVT-12 | `recordWin` giữ số sao cao nhất của mỗi quái, cộng xu bằng số sao × 10, thêm Thẻ Quái Vật lần thắng đầu, thêm 1 Bình Tim khi thắng 3 sao; quái thắng rồi thì mở chương sau. Chữ vừa trượt được nhớ (không trùng, tối đa 30, mới nhất trước). | unit |
| QVT-13 | Tiến độ lưu trong `localStorage` khóa `kl_spelling_<profileId>`, riêng từng bé; dữ liệu hỏng thì dùng mặc định (chưa có dũng sĩ, chỉ mở chương 1). Tên dũng sĩ được cắt khoảng trắng, tối đa 12 ký tự; màu khăn chỉ là một trong 4 màu của mockup, khác thì dùng màu đỏ. | unit |
| QVT-22 | Giá trị lưu ở `kl_spelling_<profileId>` chỉ có các khóa `hero` (`name` ≤ 12 ký tự, `scarf` trong 4 màu), `story`, `stars`, `coins`, `cards`, `potions`, `missed` (mã câu); không chứa mã hồ sơ, mã gia đình hay PIN. Tên dũng sĩ bỏ ký tự điều khiển và ký tự định dạng ẩn (ví dụ U+202E, U+200B) trước khi cắt; ô nhập tên nhắc "Đặt biệt danh, không cần tên thật". | unit |
| QVT-14 | `diffParts(đúng, sai)` tách chữ đúng thành phần giống và phần khác để tô màu, ví dụ `cũng`/`củng` → `c`, `ũ` (khác), `ng`. | unit |

### Giao diện (`/quai-vat`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-15 | Chưa đăng nhập thì `/quai-vat` báo "Hãy chọn người chơi trước." và có liên kết về `/`. Đăng nhập lần đầu thì hiện màn bắt đầu: ô "Tên dũng sĩ của bé", 4 nút chọn khăn quàng (`aria-pressed`), nút "Chơi ngay"; bấm thì qua 3 khung truyện ngắn rồi tới bản đồ. Lần sau mở thẳng bản đồ. | e2e |
| QVT-16 | (Sửa 12/2026, MHA-24: bản đồ có hai phần; 10 vùng dưới đây là phần mùa 1.) Bản đồ "Vương quốc Chữ Việt" có 10 vùng theo thứ tự; vùng đã mở là nút bấm, vùng chưa mở bị khóa (`disabled`, có chữ "sương mù"); vùng đã thắng hiện số sao (có chữ cho trình đọc màn hình). Đầu bản đồ có "Trang sách N/10", số xu và nút "Sổ Bí Kíp" mở bộ thẻ quái vật. | e2e |
| QVT-17 | Màn chiến đấu có tên chương, tim của dũng sĩ và máu quái vật đọc được bằng chữ ("Tim: 5/5", "Máu Rồng Hai Đầu: 5/5"), hình dũng sĩ và quái vật, lời Sẻ Dấu. Nút đáp án cao ít nhất 48 px, chữ từ 28 px. Chọn đúng thì vùng `aria-live` báo "Chính xác!" và máu quái giảm; chọn sai thì báo "Suýt nữa thôi!", hiện chữ đúng (phần khác tô màu) và câu giải thích, tim giảm. Không màn nào có chữ "Sai rồi" hay "Thua". | e2e |
| QVT-18 | Hạ quái thì hiện "Chiến thắng!", số sao, câu của quái khi thua, Thẻ Quái Vật kèm mẹo nhớ, xu nhận được, nút "Đi tiếp" và "Chơi lại". "Đi tiếp" về bản đồ, vùng vừa thắng có sao và vùng sau được mở. | e2e |
| QVT-19 | Hết tim thì hiện "Dũng sĩ mệt rồi, nghỉ chút nhé!", liệt kê các chữ vừa trượt (chữ đúng và chữ đã chọn) kèm câu giải thích, nút "Chiến tiếp"; bấm thì quay lại trận với 5 tim và máu quái giữ nguyên. | e2e |
| QVT-20 | Sảnh có thẻ "Quái Vật Tiếng Việt" là liên kết `<a href="/quai-vat">`. Trong cả ván, trang không gọi request nào ngoài `/api/*` của Kids Lab và không gửi `POST /api/attempts`; không có liên kết ra trang ngoài; axe không báo lỗi serious/critical ở màn bắt đầu, bản đồ, chiến đấu; trên điện thoại không cuộn ngang. | e2e |
| QVT-21 | Trang `/parents` nói rõ Quái Vật Tiếng Việt chỉ lưu trên máy của bé (tên dũng sĩ, màu khăn, sao, xu, thẻ, chữ vừa trượt), không gửi lên máy chủ, xóa dữ liệu trình duyệt thì mất; mục "Giữ bao lâu và cách xóa" nói dữ liệu chỉ ở máy không bị xóa theo hồ sơ. | e2e |

## Quy ước cho test

- `/quai-vat?monster=<mã>&seed=<số nguyên dương>`: bỏ qua màn bắt đầu và bản đồ, vào thẳng trận với quái đó (dùng tên
  dũng sĩ đã lưu, chưa có thì "Dũng sĩ"). Thiếu `seed` thì ngẫu nhiên.
- Vùng câu hỏi có `data-testid="qvt-question"` và thuộc tính `data-qid` là mã câu đang hỏi; nút đáp án nằm trong
  `data-testid="qvt-options"`.
- Sau khi chọn đúng, câu tiếp tự hiện sau khoảng 1 giây; sau khi chọn sai, bấm "Câu tiếp" để đi tiếp.

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không migration, không route handler mới, không gọi dịch vụ ngoài.
- Không gửi gì lên máy chủ (QVT-20). Tên dũng sĩ do bé nhập chỉ nằm trong `localStorage` của máy, cắt còn 12 ký tự và
  chỉ hiện ra bằng React (tự thoát ký tự), không dùng `dangerouslySetInnerHTML`.
- Hình nhân vật là SVG viết trong JSX, không tải ảnh hay phông ngoài.
- `localStorage` không chứa mã hồ sơ trong giá trị, chỉ trong tên khóa (giống các game khác).

## Câu hỏi còn mở

- Mục 13 kịch bản: khi hết tim là "đánh lại từ đầu?". Bản này làm theo mục 5: nghỉ, ôn chữ vừa trượt, rồi chiến tiếp với
  máu quái giữ nguyên. Đổi được nếu chị muốn.
- Đồng hồ từ cấp 3 và quái vật thưởng: chưa làm.

## Sửa 12/2026: bài mới, dạng Ghép chữ / Ghép câu, rương theo chuỗi đúng, lưu trên Supabase

Chị yêu cầu (19/12/2026): thêm nhiều bài tiếng Việt, nhiều câu hơn, nội dung phong phú hơn, hình thức câu hỏi khác (ví dụ ghép chữ);
sửa lỗi làm đúng liên tục mà không nhận sticker (nguyên nhân gốc ở [stickers.md](stickers.md), mục "Sửa 12/2026"); thông tin game và
tiến độ quản lý trên Supabase.

### Dạng câu mới

- **Ghép chữ** (`build`): câu có một `___`, bé chạm các mảnh (âm đầu, vần, dấu…) theo thứ tự để ghép thành chữ đúng.
  JSON: `{ id, monster, type: "build", text, parts: [mảnh đúng theo thứ tự], extra: [mảnh nhiễu], answer, why }`, `answer` = `parts` nối liền.
- **Ghép câu** (`order`): bé chạm các từ theo thứ tự để ghép thành câu đúng chính tả; trong các từ có từ viết sai để bẫy.
  JSON: `{ id, monster, type: "order", words: [từ đúng theo thứ tự], extra: [từ viết sai], answer, why }`, `answer` = `words` nối bằng dấu cách.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-28 | Câu `build`: `text` có đúng một `___`; `parts` 2–4 mảnh, `extra` 1–3 mảnh, mọi mảnh khác rỗng và không trùng nhau; `answer` = `parts.join('')`; không có cách chọn `parts.length` mảnh khác (theo bất kỳ thứ tự nào) mà nối lại ra `answer`; mỗi mảnh `extra` thay vào đúng vị trí một mảnh của `parts` ra chữ khác `answer`. Câu `order`: `words` 3–7 từ, `extra` 1–2 từ, mọi từ không trùng, `answer` = `words.join(' ')`, bắt đầu bằng chữ hoa và kết thúc bằng `.`, `!` hoặc `?`; không cách chọn `words.length` từ nào khác `words` (đúng thứ tự) ra `answer`. Cả hai dạng theo QVT-02 (NFC, không `http`, `://`, `<`, `>`, `why` 1–120 ký tự). | unit |
| QVT-29 | Trận: câu `build`/`order` có lựa chọn là toàn bộ mảnh (`parts`+`extra` hoặc `words`+`extra`) đã xáo theo seed; `answer(b, chuỗi)` đúng khi chuỗi bằng `answer` (bé ghép xong mới chấm). Kính Lúp với câu `build`/`order` bỏ một mảnh nhiễu (`extra`). | unit |
| QVT-30 | Giao diện câu `build`/`order`: lời dặn "Ghép các mảnh thành chữ đúng" / "Ghép các từ thành câu đúng chính tả"; ô ghép `data-testid="qvt-build"` hiện các mảnh đã chọn; mỗi mảnh là nút trong `qvt-options` (cao ≥ 48 px, chữ ≥ 28 px), chạm rồi thì mảnh đó bị khóa; nút "Xóa mảnh cuối" bỏ mảnh vừa chạm. Chọn đủ số mảnh thì tự chấm như câu khác (QVT-17); sai thì hiện câu/chữ đúng và giải thích. | e2e |
| QVT-31 | (Sửa 12/2026, MHA-22: số câu dưới đây là của mùa 1.) Ngân hàng câu: quái 1–9 mỗi con ít nhất 12 câu `pick`, 3 câu `find`, 3 câu `build`, 2 câu `order`; `phu-thuy` ít nhất 10 câu `sentence` và 4 câu `order`. Tổng ít nhất 200 câu. Câu mới thêm vào cuối danh sách, mã không đổi với câu cũ. (Sửa QVT-01: số câu tối thiểu theo QVT-31.) | unit |

Sửa QVT-10: trùm khi máu > 10 hỏi câu `pick` **và `build`** của chương 1–9 (ưu tiên câu bé từng trượt); máu 6–10 hỏi câu `find` của chương 1–9;
máu ≤ 5 hỏi câu `sentence` **và `order`** của trùm. Quái 1–9 hỏi mọi dạng trong ngân hàng của mình.

### Mỗi màn ít nhất 10 câu (sửa 12/2026)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-33 | Quái 1–9 có `MONSTER_HP` = 13 máu (`newBattle` cho `hp` = `maxHp` = 13). Đúng liên tục từ đầu, kể cả Đòn Bút Thần ở chuỗi 3, 6, 9, thì phải trả lời đúng **ít nhất 10 câu** mới hạ được quái (9 câu đúng liên tục mới gây 12 máu, câu thứ 10 hạ quái). Trùm `phu-thuy` giữ 15 máu (QVT-10), cần ít nhất 12 câu. Thanh máu hiện chữ "Máu <tên>: 13/13". | unit, e2e |

Sửa QVT-04: quái thường có 13 máu (QVT-33), không còn 5 máu. Sửa QVT-17: ví dụ chữ máu là "Máu Rồng Hai Đầu: 13/13".

### Rương theo chuỗi đúng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-23 | Trong trận, câu đúng làm chuỗi đúng đạt 5, 10, 15 … (`isStreakChest`, STK-12) thì dưới phần phản hồi hiện khối rương (`data-testid="chest"`) bằng tiếng Việt: "Chọn một rương!", ba nút "Rương 1", "Rương 2", "Rương 3"; mở ra hiện "Bé nhận được <tên>!", loại "Thường"/"Hiếm ✨", "Sticker mới!" hoặc "×N". Câu đó **không tự sang câu tiếp**: có nút "Câu tiếp" (nếu quái vừa bị hạ thì nút đưa tới màn chiến thắng). Sticker ghi vào cùng Sổ sticker (STK-04, STK-17). Câu đúng thứ 1–4 vẫn tự sang câu sau ~1 giây, không có rương. | e2e |

### Lưu trên Supabase

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-24 | Migration `0009_stickers_spelling.sql`: thêm `spelling` vào `kid_attempts_game_check`; tạo bảng `kid_spelling (profile_id uuid khóa chính → kid_profiles on delete cascade, progress jsonb là object và dưới 8000 ký tự, updated_at)`; bật RLS, không policy, thu hồi quyền `anon`, `authenticated`, chỉ `service_role`. | unit |
| QVT-25 | `cleanProgress(raw)` làm sạch tiến độ theo QVT-13/QVT-22 (dùng cho cả `localStorage` và máy chủ). `mergeProgress(a, b)`: `hero` lấy của `a` nếu có, không thì của `b`; `story` đúng nếu một trong hai đúng; `stars` mỗi quái lấy số lớn hơn; `coins`, `potions` (tổng Bình Tim đã nhận), `potionsUsed` (tổng Bình Tim đã dùng) lấy số lớn hơn; `cards` hợp hai bên theo thứ tự chương; `missed` hợp hai bên (của `a` trước), không trùng, tối đa 30. Kết quả luôn qua `cleanProgress`. | unit |
| QVT-32 | Bình Tim đếm bằng hai số chỉ tăng: `potions` (đã nhận, `recordWin` cộng 1 khi thắng 3 sao) và `potionsUsed` (đã dùng, `usePotion(p)` cộng 1 khi còn bình). Số còn lại `potionsLeft(p)` = `potions − potionsUsed` (không âm). Dùng bình trên máy này rồi gộp với bản máy chủ cũ (`mergeProgress`) thì số còn lại vẫn giảm 1, bình không quay lại. Dữ liệu cũ chỉ có `potions` thì coi `potionsUsed` = 0. | unit |
| QVT-26 | (Sửa 12/2026, SLP-01: body có thêm `id` tùy chọn, khác cookie → 409.) `GET /api/spelling` trả `{ progress }` (đã làm sạch; chưa có thì `null`) của bé trong cookie. `PUT /api/spelling { progress }`: làm sạch, gộp với bản trên máy chủ (`mergeProgress(mới, cũ)`), upsert, trả `{ progress }` sau gộp. Không cookie → 401; khác nguồn → 403; body không phải `{ progress: object }` hoặc lớn hơn 8000 ký tự → 400 và không gọi Supabase; Supabase lỗi → 502. Mã hồ sơ chỉ lấy từ cookie. | unit |
| QVT-27 | (Sửa 12/2026, SLP-07: thắng được ghi ngay khi quái hết máu.) Màn chơi: mở game thì đọc `localStorage` rồi gọi `GET /api/spelling`, hiện bản gộp (`mergeProgress(máy chủ, máy)`) và lưu lại cả hai nơi; mỗi lần lưu tiến độ (đặt tên, xem truyện, thắng, dùng Bình Tim) ghi `localStorage` rồi `PUT /api/spelling`; mạng lỗi thì vẫn chơi bằng bản trên máy. Mỗi câu trả lời được đưa vào hàng đợi `kl_queue_<mã hồ sơ>` và gửi `POST /api/attempts` (khi thắng, khi nghỉ, hoặc đủ 10 câu) với `game: "spelling"`, `skill: "spelling.<mã quái, gạch ngang thành gạch dưới>"`, `template: "spelling.<dạng câu>"`, `tier: 1`, `params: {}`, `answer`: mã câu, `correct`, `error_code`: `null` hoặc `spelling_miss`, `time_ms`. Máy chủ (`/api/attempts`) chấp nhận `game: "spelling"`. | unit, e2e |

Sửa QVT-20: trang chỉ gọi `/api/*` của Kids Lab (giờ có `POST /api/attempts`, `GET`/`PUT /api/spelling`, `/api/stickers`); vẫn không request ra ngoài.
Sửa QVT-21: trang `/parents` nói Quái Vật Tiếng Việt lưu trên máy của bé **và trên máy chủ Kids Lab** (tên dũng sĩ, màu khăn, sao, xu, thẻ,
chữ vừa trượt, từng câu trả lời), sticker cũng được lưu trên máy chủ; xóa hồ sơ ở `/admin` thì xóa cả các dữ liệu này.
Sửa QVT-13/QVT-22: giá trị lưu chỉ có các khóa đã liệt kê cộng `potionsUsed` (QVT-32), giờ được gửi cả lên máy chủ (bảng `kid_spelling`).
Sửa QVT-09: Kính Lúp dùng được cho cả câu `build`/`order` (bỏ một mảnh nhiễu, QVT-29).
QVT-24: giới hạn 8000 tính theo byte (`octet_length`) ở bảng và theo ký tự JSON ở máy chủ; tiến độ sau khi làm sạch dưới 1 KB.

### Bảo mật (bổ sung)

- Route mới `app/api/spelling` gọi `lib/server/spelling.ts` (`import 'server-only'`): `readKid`, `isCrossSite`, giới hạn kích thước,
  làm sạch bằng `cleanProgress` trước khi ghi (tên dũng sĩ bỏ ký tự ẩn, cắt 12 ký tự). Không biến môi trường mới.
- Tên dũng sĩ là biệt danh bé tự đặt (ô nhập nhắc "không cần tên thật"); vẫn chỉ hiện bằng React, không `dangerouslySetInnerHTML`.
