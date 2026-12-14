# Spec: Thẻ Skip, bỏ qua câu khó

- **Mã tiền tố:** `SKP`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/science.ts` (`canSkip`, `skip`), `lib/game/codequest.ts` (`canSkip`, `skip`), `lib/game/plan.ts` (`skipItem`),
  `components/HelpCompanion.tsx` (nút Skip), `components/Science.tsx`, `components/CodeQuest.tsx`, `components/MathDojo.tsx`.
  Dựa trên [helps.md](helps.md) (phần "Ngoài phạm vi" của HLP đã hẹn làm thẻ Skip ở PR riêng).

## Mục tiêu

Bé gặp câu quá khó có thể bấm "Skip" **một lần mỗi buổi chơi** (một trạm Science, một phiên Code Quest, một lần mở Math Dojo) để đổi sang
một câu khác cùng chủ đề, cùng tầng. Câu bị bỏ qua **không tính** đúng, sai, sao hay kết quả gửi đi.

## Ngoài phạm vi

- Reading: mỗi bài là một đoạn văn kèm đúng 4 câu gắn với đoạn đó, không có câu thay thế; Logic Lab đã có "Hint" và "Show answer"; Daily Challenge và Memory Match: không có Skip.
- Skip câu hỏi lại (câu sai ở lượt hai của Science), skip khi đã trả lời hay đang ở bước 2 của bài phương trình hai bước.
- Lưu số lần Skip lên máy chủ hay `localStorage`; tính điểm phạt.

## Quy ước

- "Buổi chơi": Science là một trạm 10 câu; Code Quest là một phiên 5 câu; Math Dojo là một lần mở trang (cả bài học). Mở lại hay chơi lại thì có lại 1 lần.
- Thay thế phải xác định theo seed (cùng đầu vào cho cùng câu thay) và không trùng với câu đã có trong buổi chơi.

## Tiêu chí chấp nhận

### Logic

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SKP-01 | Science: `canSkip(state)` đúng khi câu hiện tại chưa trả lời, không phải câu hỏi lại, trạm chưa Skip lần nào và ngân hàng còn câu chưa dùng trong trạm. `skip(state)` khi đó trả state mới: câu hiện tại được thay bằng một câu khác cùng (chủ đề, tầng) có `id` chưa có trong trạm, vị trí `pos` và các câu khác giữ nguyên, trạm ghi `skipped: true`; lựa chọn của câu mới đã xáo theo seed. Cùng đầu vào cho cùng câu thay. Không thỏa điều kiện thì `skip` trả đúng state cũ (cùng tham chiếu). | unit |
| SKP-02 | Science: câu bị bỏ không còn trong `toAttempts` và không tính vào `finish` (`total` vẫn 10, `wrongIds` không chứa nó); trạm 10 câu vẫn cho đúng 10 kết quả. Câu đã loại bằng 50:50 thì sau Skip 50:50 không áp vào câu mới. | unit |
| SKP-03 | Code Quest: `canSkip` và `skip` theo cùng quy tắc như SKP-01 (câu chưa trả lời, một lần mỗi phiên). Câu thay là chương trình cùng tầng sinh từ một seed khác với 5 seed của phiên (xác định theo seed phiên và vị trí), có `result` chạy bằng trình thông dịch. Câu bị bỏ không có trong `toAttempts`, `finish` vẫn tính trên 5 câu. | unit |
| SKP-04 | Math Dojo: `skipItem(items, index)` thay bài ở `index` bằng bài cùng `template`, cùng `tier`, seed khác (xác định theo seed cũ) và giữ nguyên các bài khác, thứ tự và số bài; chỉ áp cho bài `problem` (không áp cho `example`); `index` ngoài khoảng thì trả danh sách cũ. | unit |

### Trong game

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SKP-05 | Science, Code Quest, Math Dojo (trong lúc làm bài, chưa trả lời): có nút "Skip (1 left)" (tên truy cập "Skip, 1 left"), cao rộng ít nhất 44 px, cạnh nút Hint. Bấm thì hiện câu khác (nội dung câu đổi), số thứ tự câu giữ nguyên, nút thành "Skip used" và `disabled`. | e2e |
| SKP-06 | Sau khi trả lời câu hiện tại nút Skip bị `disabled`; sang câu kế nút vẫn "Skip used" nếu đã dùng, hoặc "Skip (1 left)" nếu chưa. Chơi lại trạm hay phiên thì có lại 1 lần. | e2e |
| SKP-07 | Skip không gửi request, không ghi `localStorage` mới, không sinh kết quả cho câu bị bỏ: chơi hết trạm Science vẫn gửi đúng 10 kết quả, Code Quest đúng 5. Math Dojo: bài bị bỏ không gửi kết quả nào và không tính vào số bài. | e2e |
| SKP-08 | Điện thoại rộng 360 px: không cuộn ngang; axe không có lỗi serious/critical; nút Skip dùng được bằng Tab, Enter, Space. | e2e |

## Bảo mật và dữ liệu cá nhân

Chỉ logic và giao diện phía trình duyệt: không request, khóa, biến môi trường, migration, cookie hay `localStorage` mới; không dữ liệu cá nhân.
Câu thay lấy từ ngân hàng câu hỏi tĩnh hoặc sinh theo seed, không nhận dữ liệu từ người dùng.
