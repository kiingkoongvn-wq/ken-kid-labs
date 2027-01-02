# Spec: Science Quiz, "Vượt cấp khám phá"

- **Mã tiền tố:** `SCI`
- **Trạng thái:** nháp (giai đoạn 3a)
- **Sửa đổi sau:** giai đoạn Expert thêm tầng 4 "Expert" (xem [expert-tier.md](expert-tier.md)); chỗ nào trong file này nói "3 tầng" hay "1–3" thì đọc là 4 tầng, 1–4.
- **File liên quan:** `content/science.json`, `lib/game/science.ts`, `components/Science.tsx`, `components/ScienceChoices.tsx`, `app/science/page.tsx`,
  `lib/server/progress.ts`, `supabase/migrations/0004_science_daily.sql`

## Mục tiêu

Bé chơi các "trạm" câu hỏi khoa học tiểu học (lớp 3-6) bằng tiếng Anh đơn giản (trình độ A2): 5 chủ đề, mỗi chủ đề 3 tầng
Easy / Medium / Hard. Mỗi trạm 10 câu trắc nghiệm; sau mỗi câu bé đọc lời giải thích ngắn, câu sai được hỏi lại một lần ở
cuối trạm. Được từ 6 câu đúng thì mở tầng kế tiếp của chủ đề đó.

## Ngoài phạm vi

- Lịch ôn ngắt quãng cho Science Quiz: kết quả được ghi nhưng không tạo dòng `kid_reviews` (PRG-11). Việc đưa câu sai quay
  lại ở những ngày sau chưa làm trong giai đoạn này.
- Gợi ý tiếng Việt cho câu hỏi hay lời giải thích (chưa cần).
- Gọi dịch vụ đọc chữ, dịch hay ảnh bên ngoài; tải ảnh hay âm thanh. Giọng đọc là `speechSynthesis` của trình duyệt.
- Lưu tầng đã mở lên máy chủ: tầng chỉ nằm trong `localStorage` của máy.
- Nội dung do phụ huynh hay bé tự nhập, hẹn giờ đếm ngược, bảng xếp hạng, huy hiệu.
- Cờ "đã duyệt" trong `content/science.json`: không có. Nội dung câu hỏi do Claude soạn, **phụ huynh phải duyệt
  `content/science.json` trước khi merge**; mô tả pull request phải nhắc việc này.

## Tiêu chí chấp nhận

### Nội dung

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SCI-01 | (Sửa ở giai đoạn Expert, xem EXP-05: thêm tầng `4` với ít nhất 14 câu mỗi chủ đề, tổng cả file ít nhất 250.) `content/science.json` có đúng 5 chủ đề `life`, `matter`, `earth_space`, `body`, `energy`; mỗi chủ đề có đủ 3 tầng `1`, `2`, `3`; mỗi (chủ đề, tầng) có ít nhất 12 câu (tổng ít nhất 180). Mỗi câu có `id` khớp `^[a-z0-9_]{1,40}$`, `question` 1–120 ký tự, `choices` gồm 3 hoặc 4 chuỗi 1–50 ký tự, `answer` là số nguyên nằm trong `choices`, `explanation` 1–140 ký tự. | unit |
| SCI-02 | `id` không trùng trong cả file; trong một câu không có hai lựa chọn giống nhau (không phân biệt hoa thường, bỏ khoảng trắng đầu cuối); `explanation` không rỗng sau khi bỏ khoảng trắng và khác `question`. | unit |
| SCI-03 | Không chuỗi nào trong `content/science.json` chứa liên kết hay mã: `http`, `www.`, `://`, `<`, `>`. | unit |

### Trạm câu hỏi

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SCI-04 | `buildStation(topic, tier, seed)` trả đúng 10 câu khác nhau, đều thuộc đúng chủ đề và tầng; mỗi câu có thứ tự lựa chọn là một hoán vị của `choices` gốc và chỉ số đáp án đúng (theo thứ tự đã xáo) trỏ đúng chữ đáp án gốc. | unit |
| SCI-05 | Cùng `topic`, `tier`, `seed` thì `buildStation` trả cùng kết quả (so sánh sâu bằng nhau); với seed 1–50 có ít nhất 40 chuỗi câu hỏi khác nhau, và có ít nhất một câu có thứ tự lựa chọn khác nhau giữa hai seed. | unit |
| SCI-06 | `answer(state, i)` với lựa chọn hợp lệ của câu hiện tại trả trạng thái mới ghi lại `ok` (đúng/sai), chỉ số lựa chọn bé chọn, và cho biết `explanation` của câu; trả lời lần hai cho cùng câu, chỉ số ngoài phạm vi, hay lúc trạm đã kết thúc thì bị bỏ qua (trạng thái không đổi). | unit |
| SCI-07 | Sau câu thứ 10, mỗi câu trả lời sai ở lần đầu được hỏi lại đúng một lần, theo thứ tự đã sai, cùng thứ tự lựa chọn; trả lời ở lượt hỏi lại không đổi số câu đúng, không đưa câu vào hàng đợi lần nữa; trạm kết thúc sau câu cuối của lượt hỏi lại (tối đa 20 câu được hỏi). Không câu sai nào thì trạm kết thúc ngay sau câu 10. | unit |
| SCI-08 | `help5050(state)` dùng được một lần mỗi trạm, khi câu hiện tại chưa trả lời: câu 4 lựa chọn thì loại đúng 2 lựa chọn sai, câu 3 lựa chọn thì loại đúng 1 lựa chọn sai; không bao giờ loại đáp án đúng; cùng seed và cùng câu thì loại cùng các lựa chọn; lựa chọn đã bị loại không chọn được (bị bỏ qua như SCI-06); lần gọi thứ hai bị bỏ qua. | unit |
| SCI-09 | Khi trạm kết thúc thì `finish(state)` trả `{ correct, total, stars, wrongIds }`: `total` là 10; `correct` là số câu đúng ở lần trả lời đầu; `stars` là 0 khi `correct` ≤ 5, 1 khi 6–7, 2 khi 8–9, 3 khi 10; `wrongIds` là `id` các câu sai ở lần đầu, theo thứ tự hỏi. Trạm chưa kết thúc thì không có kết quả (null). | unit |

### Mở tầng và lưu trên máy

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SCI-10 | (Sửa ở giai đoạn Expert, xem EXP-09: tối đa 4.) Trạm có `correct` ≥ 6 thì tầng cao nhất đã mở của chủ đề đó tăng lên tầng kế tiếp nếu đang chơi đúng tầng cao nhất đã mở (tối đa 3); chơi tầng thấp hơn tầng đã mở thì không đổi; `correct` ≤ 5 thì không đổi; tầng đã mở không bao giờ giảm. Số sao tốt nhất của từng tầng chỉ tăng, không giảm. | unit |
| SCI-11 | (Sửa 12/2026, MHA-10: `stars` có thể 5 số khi đã chơi tầng 5.) (Sửa ở giai đoạn Expert, xem EXP-09: `stars` bốn số, tầng 1–4, bản ghi cũ ba sao vẫn đọc được.) Tầng đã mở và sao tốt nhất lưu trong `localStorage` khóa `kl_science_<profileId>`, JSON `{ <topic>: { unlocked, stars: [s1, s2, s3] } }`; theo hồ sơ bé và theo chủ đề (chủ đề này không đổi chủ đề khác, bé khác trên cùng máy có tiến độ riêng); giá trị lưu hỏng, không phải JSON, hay ngoài khoảng (tầng ngoài 1–3, sao ngoài 0–3) thì dùng tầng 1 và 0 sao. Không gửi tầng đã mở lên máy chủ ngoài trường `tier` của kết quả (SCI-12). | unit |

### Ghi kết quả

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SCI-12 | (Sửa 12/2026, MHA-03: `hint_used` cũng là true khi câu đó dùng thẻ Hint.) Mỗi câu ở lần trả lời đầu tạo đúng một kết quả (lượt hỏi lại không tạo): `game` `science`, `skill` `science.<topic>`, `template` `science.q`, `tier` của trạm, `params` `{ q, pick, ok }` với `q` là vị trí của câu trong danh sách (chủ đề, tầng) theo thứ tự trong `content/science.json`, `pick` là chỉ số lựa chọn bé chọn theo thứ tự gốc của `choices` (0–3, không phải thứ tự đã xáo), `ok` là 1 nếu đúng và 0 nếu sai; `answer` là `pick` dạng chuỗi; `correct` là đúng/sai; `error_code` null; `step` null; `time_ms` là thời gian từ lúc hiện câu tới lúc trả lời (0–3600000); `hint_used` là true nếu 50:50 đã dùng ở câu đó. Mọi kết quả hợp lệ theo PRG-02. | unit |

### Giao diện, âm thanh, trợ năng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SCI-13 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) (Sửa ở giai đoạn Expert, xem EXP-30: thêm nút thứ tư "Expert".) Khi chưa đăng nhập, `/science` báo "Please choose your player first." và có liên kết về `/`; khi đã đăng nhập, `/science` hiện 5 chủ đề, mỗi chủ đề có 3 nút tầng Easy / Medium / Hard kèm số sao tốt nhất; tầng chưa mở có `disabled` và ghi "Locked"; bấm một tầng đã mở thì bắt đầu trạm. | e2e |
| SCI-14 | (Sửa 12/2026, MHA-09: thêm `tier=5` cho `matter` khi đã mở.) (Sửa ở giai đoạn Expert, xem EXP-31: `tier` 1–4.) `/science?topic=<topic>&tier=<1-3>&seed=<số nguyên dương>` bỏ qua màn chọn chủ đề và chơi `buildStation(topic, tier, seed)`, kể cả khi tầng chưa mở; kết thúc trạm vẫn cập nhật tiến độ theo SCI-10; thiếu `seed` thì ngẫu nhiên; `topic` hay `tier` không hợp lệ thì hiện màn chọn chủ đề. | e2e |
| SCI-15 | Màn câu hỏi hiện "Question N of 10" (lượt hỏi lại hiện "Try again: question M of K"), câu hỏi, và mỗi lựa chọn là một `<button>` có tên truy cập đúng chữ lựa chọn; chọn được bằng Tab rồi Enter hoặc Space. | e2e |
| SCI-16 | Sau khi chọn, vùng `aria-live` hiện "Correct ✓" hoặc "Not quite ✗" và `explanation` của câu; lựa chọn đúng có dấu ✓ trong chữ, lựa chọn bé chọn sai có dấu ✗ (không chỉ dựa vào màu); các lựa chọn khác bị khóa; nút "Next" xuất hiện và nhận focus. | e2e |
| SCI-17 | Khi trình duyệt có `speechSynthesis`: nút "Read aloud" đọc câu hỏi và các lựa chọn, sau khi trả lời thì đọc `explanation`, đều với `lang` `en-US`; nút "Mute" có `aria-pressed`, mặc định không bật; khi bật Mute thì không đọc gì. Khi trình duyệt không có `speechSynthesis` thì không hiện nút "Read aloud", game vẫn chơi được, không lỗi trên console và không request nào để đọc chữ. Không tự đọc khi chưa bấm. | e2e |
| SCI-18 | (Sửa 12/2026, SLP-08: mọi lựa chọn bị khóa 0,3 giây đầu của mỗi câu.) Nút "50:50" có tên truy cập đó, bấm thì ẩn hoặc khóa các lựa chọn bị loại và tự khóa sau khi dùng (cả ở các câu sau). | e2e |
| SCI-19 | (Sửa 12/2026, xem OPN-02..05: mọi tầng bấm được, không có "Locked" và không có dòng "<tầng> unlocked"; phần dữ liệu giữ nguyên.) Khi trạm kết thúc thì hiện "<C> of 10 correct" và "<S> stars" (S = 0 thì hiện lời động viên, không có chữ "Failed" hay "Game over"); nếu mở tầng mới thì hiện "<Tier> unlocked"; có nút quay về chọn chủ đề và nút chơi lại cùng tầng. | e2e |
| SCI-20 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) Trên `/science`, kết quả được gửi qua hàng đợi hiện có tới `POST /api/attempts`; một trạm có lượt hỏi lại vẫn chỉ gửi đúng 10 kết quả; body chỉ có các trường của SCI-12, không chứa mã hồ sơ, `question`, `choices` hay `explanation`. | e2e |
| SCI-21 | Trang `/science` không gọi request nào ngoài `/api/*` của Kids Lab và không có liên kết ra trang ngoài; không có lỗi trợ năng mức serious/critical theo axe (màn chọn chủ đề, màn câu hỏi, màn sau khi trả lời, màn kết thúc), trên cả desktop và điện thoại. | e2e |
| SCI-22 | Trên khung nhìn điện thoại rộng 360 px, màn câu hỏi không cuộn ngang và mỗi lựa chọn, nút "Next", "50:50" cao rộng ít nhất 44 px. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài. Câu hỏi là dữ liệu tĩnh trong repo,
  không có liên kết hay HTML (SCI-03); đọc chữ dùng `speechSynthesis` của trình duyệt (SCI-17, SCI-21).
- Dữ liệu ghi lên Supabase: một dòng `kid_attempts` cho mỗi câu ở lần trả lời đầu, chỉ gồm chủ đề, tầng, vị trí câu,
  lựa chọn đã chọn, đúng/sai, thời gian, có dùng 50:50 hay không. Mã hồ sơ lấy từ cookie phía máy chủ (PRG-01).
  Không có chữ tự do do bé nhập; body không có chữ câu hỏi (SCI-20).
- Không IP, không User-Agent, không email (PRG-04). Kết quả bị xóa cùng hồ sơ (PRG-10).
- `localStorage` chỉ giữ tầng đã mở và sao theo hồ sơ và chủ đề, không có tên bé (SEC-10).
- `q` là vị trí trong danh sách: sửa thứ tự câu trong `content/science.json` sẽ làm dữ liệu cũ trỏ sai câu. Nội dung mới
  thêm vào cuối danh sách của (chủ đề, tầng); đây là rủi ro về dữ liệu, không phải bảo mật.
- Đường đi khóa không đổi: chỉ `lib/server/` dùng `SUPABASE_SECRET_KEY`, `SESSION_SECRET`.

## Câu hỏi còn mở

Đã quyết (giai đoạn 3a):

- Kho tối thiểu 12 câu cho mỗi (chủ đề, tầng): trạm 10 câu lấy 10 trong 12, đủ biến thể nhờ thứ tự câu và thứ tự lựa chọn
  đổi theo seed mà viết tay vẫn khả thi (180 câu). Nhiều hơn 12 thì càng tốt.
- Câu sai hỏi lại một lần ở cuối trạm, không tính sao, không ghi kết quả; trả lời sai ở lượt hỏi lại không hỏi thêm.
- Dưới 6 câu đúng thì 0 sao và vẫn được chơi lại ngay; không có hình phạt.
- `pick` và `answer` theo thứ tự gốc của `choices` để dữ liệu không phụ thuộc seed xáo.
- 50:50 chỉ loại 1 lựa chọn ở câu có 3 lựa chọn (loại 2 thì chỉ còn đáp án đúng). Dùng 50:50 không đổi số sao; chỉ ghi
  `hint_used` ở kết quả.
- Tiến độ Science Quiz không ôn ngắt quãng trong giai đoạn này.
- Khác Memory Match: Science Quiz không tự đọc, chỉ đọc khi bé bấm "Read aloud". Nút Mute nằm ở hàng đầu, dùng chung cho mọi game
  và được nhớ (Sửa 12/2026, SND-11).

## Quy ước cho test

- `/science?topic=<topic>&tier=<1-3>&seed=<số nguyên dương>` (SCI-14), giống `/memory?...` và `/math?skill=…&seed=…`.
- `content/science.json`: `{ "<topic>": { "1": [câu…], "2": [...], "3": [...] } }`, mỗi câu
  `{ id, question, choices, answer, explanation }` (`answer` là chỉ số trong `choices` gốc).
- Tiến độ lưu ở khóa `kl_science_<profileId>` (SCI-11); hàng đợi kết quả dùng khóa `kl_queue_<profileId>` có sẵn.
- Nút: "Read aloud", "Mute", "50:50", "Next"; lưới lựa chọn có `data-testid="science-choices"`.
- API của `lib/game/science.ts` (hợp đồng đầy đủ ở chú thích đầu `tests/it/science-game.test.js`): `TOPICS`, `buildStation`,
  `start`, `current`, `feedback`, `answer`, `next`, `isDone`, `help5050`, `eliminated`, `canHelp`, `finish`, `loadProgress`,
  `saveProgress`, `afterStation`, `toAttempts` (số nhiều: trả mảng kết quả của cả trạm; thay cho `toAttempt` trong bản nháp).
- Giao diện (chốt khi viết test, giai đoạn 3a): mỗi chủ đề ở màn chọn là khối `data-testid="topic-<id>"` với `id` là `life`,
  `matter`, `earth_space`, `body`, `energy`, chứa 3 nút tên bắt đầu bằng "Easy", "Medium", "Hard" kèm chữ "<S> star(s)" (tầng
  khóa: `disabled` và chữ "Locked"); câu hỏi nằm trong `data-testid="science-question"`; khối kết quả
  `data-testid="science-result"` chứa các dòng của SCI-19 và hai nút "Choose topic", "Play again".
- Chi tiết đã quyết: nút "Read aloud" đọc câu hỏi và các lựa chọn khi chưa trả lời, sau khi trả lời thì đọc `explanation`
  (vẫn chỉ khi bé bấm); kết quả gửi lên khi trạm kết thúc (10 kết quả một lần hoặc theo lô của hàng đợi); lời động viên khi
  0 sao là một câu tiếng Anh tùy ý (không có "Failed", "Game over").
