# Spec: Chạm nhân vật nghe cổ vũ và thẻ gợi ý

- **Mã tiền tố:** `HLP`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/helps.ts` (lời gợi ý, lời cổ vũ; hàm thuần), `components/useHelps.ts`, `components/HelpCompanion.tsx`,
  `components/Companion.tsx` (thêm `onTap`), bốn game `Science`, `Reading`, `CodeQuest`, `MathDojo` và `LogicLab` (chỉ chạm nhân vật).
  Dựa trên [companions.md](companions.md).

## Mục tiêu

Bé chủ động hơn trong lúc làm bài: chạm vào nhân vật đồng hành để nghe một lời cổ vũ (không giới hạn), hoặc bấm thẻ "Hint" để xin gợi ý
cách nghĩ cho câu đang làm (tối đa 3 lần mỗi buổi chơi). Gợi ý chỉ chỉ cách suy nghĩ, **không bao giờ nói đáp án**.

## Ngoài phạm vi

- Thẻ 50:50: Science (SCI-08) và Reading đã có sẵn nút 50:50 mỗi trạm/bài một lần; không làm lại ở PR này.
- Thẻ Skip (bỏ qua câu khó, một lần mỗi buổi): cần sửa bộ máy chấm điểm của từng game, làm ở PR riêng (xem [skip.md](skip.md), SKP-01..08).
- Logic Lab đã có nút "Hint" và "Show answer" riêng (LGL-xx), nên ở đó chỉ thêm chạm nhân vật.
- Daily Challenge và Memory Match: không có gợi ý (DLY ngoài phạm vi); không thêm chạm nhân vật.
- Gợi ý theo nội dung từng câu, lưu số lần dùng lên máy chủ hay trong `localStorage`, tính điểm hay sao: không làm.
- Âm thanh hay đọc to lời gợi ý (không dùng `speechSynthesis`).

## Quy ước

- Một "buổi chơi" là một lần mở game cho tới khi bé thoát hay tải lại trang: bộ đếm gợi ý nằm trong trạng thái React, mở lại trang thì có đủ 3 lần.
- Game có gợi ý: `math`, `science`, `reading`, `code`. Mỗi game có đúng 3 gợi ý tăng dần (chung, rõ hơn, rõ nhất) viết bằng tiếng Anh, cho mọi câu của game đó.

## Tiêu chí chấp nhận

### Logic (`lib/game/helps.ts`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HLP-01 | `HINT_LIMIT` là 3. `hintsLeft(used)` trả `3 − used` kẹp trong 0..3 (giá trị không phải số nguyên hay âm coi như 0 đã dùng). `hintAt(game, used)` trả gợi ý thứ `used + 1` của game (0, 1, 2) và trả `null` khi `used` ≥ 3, khi `used` không hợp lệ hay game không có gợi ý (`daily`, `memory`, chuỗi lạ). | unit |
| HLP-02 | Mỗi game `math`, `science`, `reading`, `code` có đúng 3 gợi ý khác nhau, mỗi gợi ý dài 20–140 ký tự, là chữ thuần (không HTML, không chữ số, không dấu `=`); không câu nào chứa các cụm "the answer is" hay "correct answer"; cả ba gợi ý của game đều không giống gợi ý của game khác. Vì mỗi gợi ý là chuỗi tĩnh dùng cho mọi câu nên không thể chứa đáp án của một câu cụ thể. | unit |
| HLP-03 | `cheerLine(name, n)` trả một trong 4 lời cổ vũ tiếng Anh của nhân vật (mỗi nhân vật có đúng 4 lời khác nhau, 10–80 ký tự), chọn theo `n` mod 4 (n không hợp lệ coi như 0); nhân vật lạ dùng Pip; cùng đầu vào cho cùng kết quả (không ngẫu nhiên, không giờ). | unit |

### Nhân vật chạm được (`components/Companion.tsx`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HLP-04 | (Sửa 12/2026, ICO-17: tên là tên của nhân vật đang hiện, theo dạng và tên bố mẹ đặt.) `<Companion>` không có `onTap` thì render giống trước (không có `<button>`, giữ CMP-08); có `onTap` thì hình nhân vật nằm trong một `<button type="button">` có tên truy cập "Tap <Tên nhân vật> for a cheer", hình vẫn `aria-hidden`, nút rộng và cao ít nhất 44 px, bấm gọi `onTap`; dòng thoại giữ `aria-live="polite"`. | unit, e2e |

### Trong game

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HLP-05 | Trong Science, Reading, Code Quest, Math Dojo và Logic Lab: chạm nhân vật thì dòng thoại đổi thành lời cổ vũ của nhân vật đó (đổi tiếp qua các lần chạm, quay vòng sau 4 lần), không giới hạn số lần, không gửi request, không ghi `localStorage`, không đổi kết quả hay sao. | e2e |
| HLP-06 | Trong Science, Reading, Code Quest, Math Dojo (trong lúc làm bài, chưa trả lời): có nút "Hint (3 left)" (tên truy cập "Hint, 3 left"). Bấm thì dòng thoại của nhân vật hiện gợi ý thứ nhất của game và nút thành "Hint (2 left)"; bấm tiếp ra gợi ý 2 rồi 3; sau lần thứ ba nút bị `disabled` và ghi "No hints left". Gợi ý hiện trong vùng `aria-live`. | e2e |
| HLP-07 | Bộ đếm gợi ý giữ nguyên khi sang câu kế (không hồi lại 3 lần mỗi câu); sang câu mới hay trả lời xong thì lời gợi ý đang hiện được thay bằng lời thoại thường của câu. Nút Hint bị `disabled` sau khi đã trả lời câu hiện tại và dùng lại được ở câu kế nếu còn lượt. | e2e |
| HLP-08 | (Sửa 12/2026, MHA-03: câu có dùng thẻ Hint gửi `hint_used: true`.) Gợi ý không đổi kết quả: số kết quả gửi `/api/attempts`, `correct`, `hint_used`, sao và nội dung câu hỏi y như khi không dùng gợi ý; trang không gọi request nào ngoài `/api/*` và không có khóa `localStorage` mới. | e2e |
| HLP-09 | Trên điện thoại rộng 360 px: nút Hint và nút nhân vật cao rộng ít nhất 44 px, trang không cuộn ngang; axe không có lỗi serious/critical khi đang hiện gợi ý; Hint và nhân vật dùng được bằng Tab, Enter, Space. | e2e |

## Bảo mật và dữ liệu cá nhân

Chỉ giao diện phía trình duyệt: chuỗi tĩnh trong repo, không request mới, không khóa, biến môi trường, migration, `localStorage`
hay cookie mới; không dữ liệu cá nhân. Lời gợi ý và cổ vũ render qua JSX (tự escape), không `innerHTML`.
