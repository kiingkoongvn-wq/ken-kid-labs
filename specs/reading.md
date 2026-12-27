# Spec: STEM Reading, "Đọc hiểu khoa học"

- **Mã tiền tố:** `RDG`
- **Trạng thái:** nháp (giai đoạn 3c)
- **Sửa đổi sau:** giai đoạn Expert thêm cấp B3 = mức `3` (xem [expert-tier.md](expert-tier.md)); chỗ nào trong file này nói "hai mức", "mức 1–2", B1/B2 hay `stars` hai số thì đọc là ba mức, 1–3, ba số; `tier` của kết quả là mức (1, 2 hoặc 3).
- **File liên quan:** `content/reading.json`, `lib/game/reading.ts`, `components/Reading.tsx`, `app/reading/page.tsx`,
  `lib/server/progress.ts`, `supabase/migrations/0006_reading.sql`

## Mục tiêu

Bé 中1–中2 đọc các đoạn văn tiếng Anh ngắn về khoa học và công nghệ (trình độ B1 rồi B2), sau đó trả lời 4 câu trắc nghiệm
rèn đọc hiểu và tư duy suy luận: tìm chi tiết, hiểu từ, suy ra điều không viết thẳng, và lập luận logic. Có 5 chủ đề
(Space, Technology, Human Body, Environment, Math & Logic), mỗi chủ đề 2 mức B1 và B2. Làm đủ tốt ở B1 thì mở B2 của chủ đề đó.

## Ngoài phạm vi

- Lịch ôn ngắt quãng: kết quả `reading` được ghi nhưng không tạo dòng `kid_reviews` (PRG-11).
- Dịch hay gợi ý tiếng Việt hoặc tiếng Nhật cho đoạn văn; gọi dịch vụ đọc chữ, từ điển, dịch hay ảnh bên ngoài; tải ảnh
  hay âm thanh. Giọng đọc là `speechSynthesis` của trình duyệt.
- Câu hỏi hỏi lại câu sai, 50:50, hẹn giờ đếm ngược, bảng xếp hạng, huy hiệu.
- Lưu tầng đã mở hay lịch sử bài đã đọc lên máy chủ: chỉ nằm trong `localStorage` của máy.
- Câu trả lời tự luận hay chữ bé nhập: mọi câu đều trắc nghiệm.
- Đo tốc độ đọc đoạn văn: chỉ ghi thời gian trả lời từng câu.
- Cờ "đã duyệt" trong `content/reading.json`: không có. Các đoạn văn do Claude soạn, **phụ huynh phải đọc duyệt toàn bộ
  `content/reading.json` (đúng khoa học, hợp tuổi, tiếng Anh tự nhiên) trước khi merge**; mô tả pull request phải nhắc việc
  này. Đây là việc của người, không phải tiêu chí tự động.

## Tiêu chí chấp nhận

### Nội dung

Cấu trúc `content/reading.json`: `{ "<topic>": { "1": [đoạn…], "2": [đoạn…] } }`; `topic` là `space`, `technology`, `body`,
`environment`, `math_logic`; mức `1` là B1, mức `2` là B2. Mỗi đoạn:
`{ id, title, text, glossary, questions }`, trong đó `text` là mảng chuỗi (mỗi chuỗi một đoạn văn), `glossary` là mảng
`{ word, meaning }`, `questions` là mảng 4 câu `{ type, question, choices, answer, explanation }`.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RDG-01 | (Sửa ở giai đoạn Expert, xem EXP-20: thêm mức `3` với ít nhất 4 đoạn mỗi chủ đề.) `content/reading.json` có đúng 5 chủ đề `space`, `technology`, `body`, `environment`, `math_logic`; mỗi chủ đề có đủ hai mức `1` và `2`; mỗi (chủ đề, mức) có ít nhất 3 đoạn (tổng ít nhất 30). Mỗi đoạn có `id` khớp `^[a-z0-9_]{1,40}$` và `title` 1–60 ký tự. | unit |
| RDG-02 | (Mức 3 theo EXP-21: 200–280 từ, 3–4 đoạn văn.) Số từ của đoạn (ghép các đoạn văn của `text` bằng một dấu cách, tách theo khoảng trắng) nằm trong 90–140 với mức 1 và 140–200 với mức 2; `text` có 2–4 đoạn văn, mỗi đoạn văn là chuỗi 1–700 ký tự. | unit |
| RDG-03 | Mỗi đoạn có đúng 4 câu hỏi; mỗi câu có `type` thuộc `detail`, `vocabulary`, `inference`, `reasoning`, `question` 1–120 ký tự, `choices` đúng 4 chuỗi 1–60 ký tự không trùng nhau (không phân biệt hoa thường, bỏ khoảng trắng đầu cuối), `answer` là số nguyên 0–3, `explanation` 1–140 ký tự và khác `question`. Trong 4 câu của một đoạn có ít nhất một câu `detail` và ít nhất một câu `inference` hoặc `reasoning`. | unit |
| RDG-04 | `glossary` của mỗi đoạn có 0–4 mục `{ word, meaning }`; `word` 1–30 ký tự, `meaning` 1–60 ký tự, hai trường không rỗng sau khi bỏ khoảng trắng; `word` không trùng nhau trong một đoạn và xuất hiện trong `text` của chính đoạn đó (không phân biệt hoa thường). | unit |
| RDG-05 | `id` của đoạn không trùng trong cả file; `title` không trùng trong cả file; không chuỗi nào trong `content/reading.json` có khoảng trắng thừa ở đầu hay cuối hoặc ký tự xuống dòng. | unit |
| RDG-06 | Không chuỗi nào trong `content/reading.json` chứa liên kết hay mã: `http`, `www.`, `://`, `<`, `>` (cùng quy tắc SEC-09, xem SEC-12). | unit |

### Chọn đoạn và dựng bài

Tên hàm là hợp đồng cho test (đầy đủ ở phần "Quy ước cho test").

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RDG-07 | `pickPassage(topic, level, seed, readIds)` trả một đoạn thuộc đúng (chủ đề, mức) cùng vị trí `p` của nó trong danh sách (chủ đề, mức) theo thứ tự trong file. Cùng bốn tham số thì trả cùng đoạn. Với seed 1–50 và `readIds` rỗng có ít nhất 2 đoạn khác nhau được chọn. | unit |
| RDG-08 | Khi `readIds` có một số đoạn của (chủ đề, mức) nhưng chưa phải tất cả thì `pickPassage` chỉ trả đoạn chưa đọc, với mọi seed 1–50; khi tất cả đều đã đọc thì vẫn trả một đoạn của (chủ đề, mức) đó (quay vòng) và không lỗi; `id` lạ hay không phải chuỗi trong `readIds` bị bỏ qua. | unit |
| RDG-09 | `buildSession(passage, seed)` trả đúng 4 câu theo thứ tự trong file; mỗi câu có thứ tự lựa chọn là một hoán vị của `choices` gốc, chỉ số đáp án đúng (theo thứ tự đã xáo) trỏ đúng chữ đáp án gốc, và `order[i]` là chỉ số gốc của lựa chọn đang ở vị trí `i`. Cùng `passage` và `seed` thì kết quả bằng nhau (so sánh sâu); với seed 1–50 có ít nhất một câu có thứ tự lựa chọn khác nhau giữa hai seed. | unit |

### Trạng thái bài

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RDG-10 | `answer(state, i)` với lựa chọn hợp lệ của câu hiện tại trả trạng thái mới ghi lại đúng/sai và chỉ số bé chọn, và `feedback` cho biết `explanation` của câu; trả lời lần hai cho cùng câu, chỉ số ngoài 0–3 hay không phải số nguyên, hay lúc bài đã kết thúc thì bị bỏ qua (trạng thái không đổi); `next` chỉ đi tiếp khi câu hiện tại đã trả lời; bài kết thúc (`isDone`) ngay sau khi trả lời câu thứ 4 và không có câu nào bị hỏi lại. | unit |
| RDG-11 | Khi bài kết thúc thì `finish(state)` trả `{ correct, total, stars }`: `total` là 4; `correct` là số câu đúng; `stars` là 0 khi `correct` ≤ 1, 1 khi `correct` là 2, 2 khi là 3, 3 khi là 4. Bài chưa kết thúc thì trả null. | unit |

### Mở mức và lưu trên máy

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RDG-12 | (Sửa ở giai đoạn Expert, xem EXP-24: mức 2 mở mức 3 cùng luật; tối đa 3.) Làm xong một đoạn mức 1 với `correct` ≥ 3 thì mức đã mở của chủ đề đó thành 2; `correct` ≤ 2 thì không đổi; làm xong đoạn mức 2 thì không đổi mức đã mở; mức đã mở không bao giờ giảm. Số sao tốt nhất của từng mức chỉ tăng, không giảm. Chủ đề này không đổi chủ đề khác. | unit |
| RDG-13 | (Sửa ở giai đoạn Expert, xem EXP-24: `unlocked` 1–3, `stars` ba số, bản ghi cũ hai sao vẫn đọc được.) Mức đã mở, sao tốt nhất và các đoạn đã đọc lưu trong `localStorage` khóa `kl_reading_<profileId>`, đúng một bản ghi JSON `{ "topics": { "<topic>": { "unlocked": 1|2, "stars": [s1, s2] } }, "read": ["<id>", …] }` với `stars` là hai số nguyên 0–3. Bé khác trên cùng máy có bản ghi riêng. Giá trị lưu hỏng, không phải JSON, sai kiểu hay ngoài khoảng (mức ngoài 1–2, sao ngoài 0–3, `read` không phải mảng chuỗi) thì phần hỏng dùng mặc định (mức 1, 0 sao, chưa đọc đoạn nào) mà không lỗi; `read` chỉ giữ `id` có thật trong `content/reading.json`. | unit |
| RDG-14 | Khi bài kết thúc thì `id` của đoạn được thêm vào cuối `read` (đã có thì chuyển xuống cuối, không trùng); `read` giữ tối đa 200 `id` mới nhất; kể cả khi chơi đoạn ép theo RDG-18 hay mức chưa mở. Không gửi mức đã mở hay `read` lên máy chủ ngoài trường `tier` của kết quả (RDG-15). | unit |

### Ghi kết quả

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RDG-15 | (Sửa ở giai đoạn Expert, xem EXP-25: `tier` là 1, 2 hoặc 3; B3 ghi `tier` 3.) `toAttempts(state)` trả đúng 4 kết quả (mỗi câu một, theo thứ tự câu; chỉ lần trả lời đầu): `game` `reading`, `skill` `reading.<topic>`, `template` `reading.<type>` (`type` của câu: `detail`, `vocabulary`, `inference` hoặc `reasoning`), `tier` là mức (1 hoặc 2), `params` `{ p, q, pick, ok }` với `p` là vị trí của đoạn trong danh sách (chủ đề, mức) theo thứ tự trong file (số nguyên ≥ 0), `q` là số thứ tự câu 1–4, `pick` là chỉ số lựa chọn bé chọn theo thứ tự gốc của `choices` (0–3, không phải thứ tự đã xáo), `ok` là 1 nếu đúng và 0 nếu sai; `answer` là `pick` dạng chuỗi; `correct` là đúng/sai; `error_code` null; `step` null; `time_ms` là thời gian từ lúc hiện câu tới lúc trả lời (0–3600000); `hint_used` false. Mọi kết quả hợp lệ theo PRG-02. | unit |

### Giao diện, âm thanh, trợ năng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RDG-16 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) (Sửa ở giai đoạn Expert, xem EXP-34: thêm nút "B3".) Khi chưa đăng nhập, `/reading` báo "Please choose your player first." và có liên kết về `/`; khi đã đăng nhập, `/reading` hiện 5 chủ đề, mỗi chủ đề có hai nút mức "B1" và "B2" kèm số sao tốt nhất ("<S> star(s)"); mức chưa mở có `disabled` và ghi "Locked"; bấm một mức đã mở thì hiện màn đọc đoạn văn. | e2e |
| RDG-17 | (Sửa ở giai đoạn Expert, xem EXP-34: `level` 1–3.) `/reading?topic=<topic>&level=<1-2>&seed=<số nguyên dương>` bỏ qua màn chọn chủ đề và chơi đoạn mà `pickPassage(topic, level, seed, readIds)` trả với `readIds` đọc từ `localStorage` (RDG-13), kể cả khi mức chưa mở; thiếu `seed` thì ngẫu nhiên; `topic` hay `level` không hợp lệ thì hiện màn chọn chủ đề. | e2e |
| RDG-18 | `&passage=<id>` (tùy chọn) ép chơi đúng đoạn có `id` đó nếu nó thuộc (chủ đề, mức) trong URL; `id` lạ hay thuộc (chủ đề, mức) khác thì bị bỏ qua như không có tham số. `seed` vẫn quyết định thứ tự lựa chọn. | e2e |
| RDG-19 | Màn đọc hiện tên chủ đề và mức, `title` làm heading, từng đoạn văn của `text` là một `<p>` trong `data-testid="reading-passage"`, và dưới chữ có mục "Words" liệt kê các mục `glossary` dạng "word: meaning" (không có mục này nếu `glossary` rỗng); có nút "Start questions" để sang câu hỏi; chưa có câu hỏi nào hiện trước khi bấm nút. | e2e |
| RDG-20 | Màn câu hỏi hiện "Question N of 4", câu hỏi trong `data-testid="reading-question"`, mỗi lựa chọn là một `<button>` có tên truy cập đúng chữ lựa chọn trong `data-testid="reading-choices"`; chọn được bằng Tab rồi Enter hoặc Space; đoạn văn vẫn hiện trên màn câu hỏi, và nút "Hide text" / "Show text" (có `aria-expanded`) ẩn hay hiện đoạn văn mà không mất câu đang làm. | e2e |
| RDG-21 | Sau khi chọn, vùng `aria-live` hiện "Correct ✓" hoặc "Not quite ✗" và `explanation` của câu; lựa chọn đúng có dấu ✓ trong chữ, lựa chọn bé chọn sai có dấu ✗ (không chỉ dựa vào màu); các lựa chọn khác bị khóa; nút "Next" (ở câu cuối là "See result") xuất hiện và nhận focus. | e2e |
| RDG-22 | Khi trình duyệt có `speechSynthesis`: mỗi đoạn văn có nút tên bắt đầu bằng "Read aloud" (đọc đúng đoạn văn đó, `lang` `en-US`, tên truy cập phân biệt được các đoạn, ví dụ "Read aloud paragraph 2"); nút "Mute" có `aria-pressed`, mặc định không bật, bật thì không đọc gì. Khi không có `speechSynthesis` thì không hiện nút "Read aloud", game vẫn chơi được, không lỗi console và không request nào để đọc chữ. Không tự đọc khi chưa bấm. | e2e |
| RDG-23 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) (Sửa ở giai đoạn Expert, xem EXP-34: mở B3 thì hiện "B3 unlocked".) Khi bài kết thúc thì hiện "<C> of 4 correct" và "<S> stars" (S = 0 thì hiện lời động viên, không có chữ "Failed" hay "Game over"); nếu mở B2 thì hiện "B2 unlocked"; có nút "Next passage" (đoạn kế cùng chủ đề và mức, seed mới, ưu tiên đoạn chưa đọc theo RDG-08) và nút "Choose topic". | e2e |
| RDG-24 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) Trên `/reading`, đúng 4 kết quả (RDG-15) được gửi qua hàng đợi hiện có tới `POST /api/attempts` sau khi bé trả lời câu thứ 4 (một lần gửi, không gửi trước đó); body chỉ có các trường của RDG-15, không chứa mã hồ sơ, tên bé, `title`, đoạn văn, `question`, `choices` hay `explanation`. | e2e |
| RDG-25 | Trang `/reading` không gọi request nào ngoài `/api/*` của Kids Lab và không có liên kết ra trang ngoài; không có lỗi trợ năng mức serious/critical theo axe (màn chọn chủ đề, màn đọc, màn câu hỏi, màn sau khi trả lời, màn kết thúc), trên cả desktop và điện thoại. | e2e |
| RDG-26 | Đoạn văn, câu hỏi và lựa chọn có cỡ chữ tính toán ít nhất 18 px; đoạn văn rộng tối đa 44 rem trên desktop (dòng chữ không quá dài). Trên khung nhìn điện thoại rộng 360 px, các màn đọc và câu hỏi không cuộn ngang và mỗi lựa chọn, nút "Start questions", "Next", "Read aloud", "Mute", "Hide text" cao rộng ít nhất 44 px. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài. Đoạn văn là dữ liệu tĩnh trong repo,
  không có liên kết hay HTML (RDG-06, SEC-12); đọc chữ dùng `speechSynthesis` của trình duyệt (RDG-22, RDG-25).
- Dữ liệu ghi lên Supabase: bốn dòng `kid_attempts` mỗi đoạn, chỉ gồm chủ đề, mức, loại câu, vị trí đoạn và câu, lựa chọn đã
  chọn, đúng/sai, thời gian. Mã hồ sơ lấy từ cookie phía máy chủ (PRG-01). Không có chữ tự do do bé nhập; body không
  có chữ đoạn văn hay câu hỏi (RDG-24).
- Không IP, không User-Agent, không email (PRG-04). Kết quả bị xóa cùng hồ sơ (PRG-10).
- `localStorage` chỉ giữ mức đã mở, sao và `id` các đoạn đã đọc theo hồ sơ, không có tên bé (SEC-13).
- `p` là vị trí trong danh sách: sửa thứ tự đoạn trong `content/reading.json` sẽ làm dữ liệu cũ trỏ sai đoạn; đoạn mới thêm
  vào cuối danh sách của (chủ đề, mức). Cũng vậy với `id` đã lưu ở máy: xóa hay đổi `id` thì máy coi như chưa đọc (RDG-13).
  Đây là rủi ro về dữ liệu, không phải bảo mật.
- Đường đi khóa không đổi: chỉ `lib/server/` dùng `SUPABASE_SECRET_KEY`, `SESSION_SECRET`.

## Câu hỏi còn mở

Đã quyết (giai đoạn 3c):

- Chủ đề: `space`, `technology`, `body`, `environment`, `math_logic` (toán và đố logic, hợp mục tiêu rèn suy luận).
  Mức 1 = B1, mức 2 = B2. Kho tối thiểu 3 đoạn cho mỗi (chủ đề, mức), tổng ít nhất 30; nhiều hơn thì càng tốt.
- Độ dài: B1 90–140 từ, B2 140–200 từ, 2–4 đoạn văn ngắn (RDG-02). Đo bằng số từ tách theo khoảng trắng.
- Mỗi đoạn đúng 4 câu theo thứ tự trong file; loại câu cố định theo từng câu (có ít nhất một `detail` và một `inference` hoặc
  `reasoning`). Không hỏi lại câu sai, không 50:50 (khác Science Quiz).
- Sao: 4 đúng = 3 sao, 3 đúng = 2 sao, 2 đúng = 1 sao, 0–1 đúng = 0 sao kèm lời động viên (RDG-11).
- Mở B2: một đoạn B1 của chủ đề làm xong với ít nhất 3 câu đúng (RDG-12). Chỉ có 2 mức nên không dùng thẳng `lib/game/tiers.ts`
  (nó cố định 3 mức); implementer được dùng lại phép "sao chỉ tăng, mở khi đúng ở mức cao nhất đã mở" của `bumpTiers`
  miễn hành vi đúng RDG-12 và định dạng lưu đúng RDG-13 (một bản ghi duy nhất, `stars` đúng 2 số).
- Chọn đoạn: ưu tiên đoạn chưa đọc, hết thì quay vòng (RDG-08); "Next passage" dùng seed mới và cùng chủ đề, mức.
- Gửi kết quả: một lần sau câu thứ 4, thêm 4 kết quả vào hàng đợi rồi gửi, giống Science Quiz và Daily Challenge. Bé bỏ giữa
  chừng thì không ghi gì (đoạn chưa tính là đã đọc).
- Giọng đọc: nút theo từng đoạn văn, không đọc câu hỏi; không tự đọc; nút Mute dùng chung và được nhớ (Sửa 12/2026, SND-11).
- Đoạn văn hiện cả ở màn câu hỏi, có nút ẩn/hiện (dùng được trên mọi khung nhìn, hữu ích nhất trên điện thoại). Mặc định hiện.
- `pick` và `answer` theo thứ tự gốc của `choices` để dữ liệu không phụ thuộc seed xáo.
- `hint_used` luôn false (game này không có gợi ý).
- Đoạn văn do Claude soạn, phụ huynh phải duyệt trước khi merge (xem "Ngoài phạm vi").

## Quy ước cho test

- `/reading?topic=<topic>&level=<1-2>&seed=<số nguyên dương>[&passage=<id>]` (RDG-17, RDG-18), giống `/science?...`.
- `content/reading.json` có cấu trúc ở đầu phần "Tiêu chí chấp nhận"; `answer` là chỉ số trong `choices` gốc.
- Tiến độ lưu ở khóa `kl_reading_<profileId>` (RDG-13); hàng đợi kết quả dùng khóa `kl_queue_<profileId>` có sẵn.
- API của `lib/game/reading.ts` (hợp đồng đầy đủ ở chú thích đầu `tests/unit/reading-game.test.js`): `TOPICS`, `isTopic`,
  `passagesOf(topic, level)`, `pickPassage(topic, level, seed, readIds)` trả `{ passage, p }`, `buildSession(passage, seed)`,
  `start`, `current`, `feedback`, `answer`, `next`, `isDone`, `finish`, `loadProgress`, `saveProgress`, `afterSession`
  (cập nhật `topics` và `read`), `toAttempts` (trả mảng 4 kết quả).
- Giao diện (chốt khi viết test): mỗi chủ đề ở màn chọn là khối `data-testid="topic-<id>"` với `id` là `space`, `technology`,
  `body`, `environment`, `math_logic`, chứa hai nút tên bắt đầu bằng "B1", "B2" kèm "<S> star(s)" (mức khóa: `disabled` và
  chữ "Locked"). Màn đọc: `data-testid="reading-passage"` chứa heading `title` và các `<p>`; mục "Words" là heading rồi danh
  sách `data-testid="reading-words"`. Màn câu hỏi có `reading-question`, `reading-choices`; kết quả `data-testid="reading-result"`
  chứa các dòng của RDG-23 và nút "Next passage", "Choose topic". Các nút khác: "Start questions", "Hide text"/"Show text",
  "Read aloud paragraph N", "Mute", "Next", "See result".
- Dữ liệu e2e dùng `seed` và `passage` để có đoạn cố định; test e2e không phụ thuộc chữ cụ thể của đoạn văn nào (đọc
  `content/reading.json` để lấy đáp án đúng, như test Science).
- Chốt khi viết test (3c): `buildSession(passage, seed)` trả `{ topic, level, p, seed, passage, questions }`, trong đó topic, level, p
  được tra theo `passage.id` (id không trùng toàn file, RDG-05); mỗi câu của `questions` là `{ type, question, choices (đã xáo),
  answer (chỉ số đã xáo), order, explanation }`. `afterSession(progress, session, result)` nhận chính `session` (dùng `session.topic`,
  `session.level`, `session.passage.id`) và kết quả của `finish`. `Progress` là `{ topics: Record<Topic, { unlocked, stars }>, read }`,
  `loadProgress` luôn trả đủ 5 chủ đề. `answer(state, i, elapsedMs)` nhận vị trí đã xáo; `current(state)` trả `{ question, number, of: 4 }`
  và sau câu 4 vẫn trả câu 4.
- Tên hiển thị của chủ đề (màn chọn và màn đọc): Space, Technology, Human Body, Environment, Math & Logic; mức hiện là "B1", "B2".
- Màn đọc: heading đầu tiên trong `reading-passage` là `title`; mục "Words" là heading tên đúng "Words" rồi `reading-words` với mỗi mục
  là một `<li>` "word: meaning". Màn câu hỏi vẫn dùng `reading-passage` (các `<p>`) khi đang hiện chữ.
- Test e2e kiểm cỡ chữ theo từng đoạn chữ thật (phần tử chứa văn bản), không theo khung bọc; kiểm kích thước 44 px cho nút "Read aloud"
  và "Mute" ở mọi màn mà chúng có mặt. Chữ "<S> star(s)" được so khớp không cần dấu cách phía sau (kết quả có thể liền chữ kế tiếp).
- Trang bố mẹ (HUB-14): đoạn nói về STEM Reading có các cụm "mỗi đoạn (văn) … bốn (hoặc 4) kết quả", "không ghi chữ", "không ghi … nội dung
  đoạn văn"; phần tiến độ (Sửa 12/2026, SAV-17): lưu trên máy chủ, đổi máy vẫn chơi tiếp được.
