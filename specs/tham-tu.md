# Spec: Logic Lab, "Thám tử phá án"

- **Mã tiền tố:** `DET`
- **Trạng thái:** đã duyệt hướng làm ngày 26/12/2026 (thẻ chọn "Đổi cả hai, Code Quest trước"), chờ duyệt khi merge
- **File liên quan:** `lib/game/cases.ts` (luật chơi), `lib/game/caseList.ts` (32 vụ án), `components/LogicLab.tsx`,
  `components/detective/*.tsx`, `lib/game/save.ts`, `lib/server/save.ts`

## Mục tiêu

Logic Lab cũ giống phiếu bài tập nên ít bé chơi. Bản mới biến mỗi câu đố thành một vụ án nhỏ và hiền ("Who ate the cake?"): bé
lục căn phòng để tìm thẻ manh mối, đánh dấu ✗ và ✓ lên bảng, rồi chỉ ra ai làm. Chỉ nhầm thì người đó đưa ra đúng những thẻ
chứng minh mình không làm, nên bé biết mình sai ở đâu.

## Ngoài phạm vi

- Vụ án bạo lực, đáng sợ hay có hình phạt; đếm giờ, âm thanh, bảng xếp hạng.
- Bé tự viết vụ án. Bố mẹ chọn level bắt đầu (việc riêng).

## Quy ước

- **32 vụ, 4 tập hồ sơ, mỗi tập 8 vụ.** Mã vụ là `<tập>-<số>`, ví dụ `2-3`. Mỗi vụ có một người làm.
- **Dữ kiện** của một người: ở đâu, uống gì, mặc gì, cầm gì. Tập 1: 3 người, 1 dữ kiện. Tập 2: 3 người, 2 dữ kiện. Tập 3:
  4 người, 2 dữ kiện. Tập 4: 4 người, 3 dữ kiện. Trong một vụ không có hai người trùng dữ kiện.
- **Bảng** có một lưới cho mỗi dữ kiện: hàng là người, cột là giá trị.

## Tiêu chí chấp nhận

### Vụ án

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DET-01 | Có đúng 32 vụ, đúng số người và dữ kiện của từng tập; tên vụ, món đồ, lời nhận lỗi không trùng nhau. Cùng một mã luôn ra cùng một vụ. | unit |
| DET-02 | Thử hết mọi cách sắp xếp thì mỗi vụ có đúng một lời giải (dữ kiện của mọi người và người làm), khớp mọi thẻ. | unit |
| DET-03 | Vụ nào cũng giải được bằng cách loại trừ từng bước trên bảng, không phải đoán thử. | unit |
| DET-04 | Không có thẻ thừa: bỏ bất kỳ thẻ nào thì không còn suy ra được lời giải. Số thẻ: tập 1 có 3, tập 2 có 4–6, tập 3 có 5–8, tập 4 có 7–11. Tập 2 trở đi có thẻ nối hai dữ kiện. | unit |
| DET-05 | Thẻ là câu tiếng Anh ngắn thì quá khứ, bắt đầu bằng chữ hoa, kết thúc bằng dấu chấm, kèm hình. Thẻ không nói thẳng tên người làm. | unit |

### Luật chơi

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DET-06 | Chạm một ô trên bảng: trống → ✗ → ✓ → trống. Mỗi hàng và mỗi cột chỉ có một ✓; các ô còn trống cùng hàng, cùng cột với ✓ tự hiện ✗, bỏ ✓ thì tự mất. | unit, e2e |
| DET-07 | Chỉ được chỉ ra người làm sau khi tìm đủ thẻ. Chỉ nhầm thì người đó đưa ra ít thẻ nhất đủ chứng minh mình không làm, và không bị chỉ lại nữa. | unit, e2e |
| DET-08 | Ba sao, ba mục tiêu: tìm ra người làm; đúng ngay lần đầu; hàng của người làm trên bảng đã đánh ✓ đúng ở mọi dữ kiện. Vụ nào cũng phá được, không có thua. | unit, e2e |
| DET-09 | Hint chỉ một việc: nếu có dấu sai thì chỉ hàng có dấu sai; nếu không thì chỉ thẻ cho bước tiếp theo, hoặc nói đúng hàng hay cột chỉ còn một ô. Làm theo Hint mãi thì đầy bảng. Dùng Hint không mất sao. | unit, e2e |

### Tiến độ và dữ liệu

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DET-10 | Sao tốt nhất từng vụ lưu ở `kl_cases_<mã hồ sơ>`, sao chỉ tăng, hai tab không xóa sao của nhau; dữ liệu hỏng về 0; bộ nhớ bị chặn vẫn chơi được. | unit |
| DET-11 | Sao theo bé sang máy khác trong mục `cases` của bản lưu, gộp lấy sao cao hơn. Trang cũ gửi bản lưu không có mục này thì máy chủ giữ mục đang lưu. Sao Logic Lab cũ giữ nguyên. | unit |
| DET-12 | Cấp bậc theo tổng sao: Rookie 0, Helper 10, Detective 24, Inspector 44, Chief 66, Master 90. | unit |
| DET-13 | Khi phá án lần đầu hoặc được nhiều sao hơn trước thì gửi đúng một kết quả: `game` `logic`, `skill` `logic.deduction`, `template` `logic.t<tập>`, `tier` là tập, `params` chỉ gồm số `{ s, stars, checks, hint }`, `correct` là đúng ngay lần đầu. Máy chủ nhận mọi kết quả này. | unit, e2e |

### Giao diện

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DET-14 | `/logic` là sổ tay vụ án: 4 tập, mỗi tập 8 vụ kèm sao, vụ đã phá hiện hình món đồ, cấp bậc, tổng sao và vụ nên phá tiếp. Mọi vụ bấm được. Bốn nút "Tier …" của câu đố cũ thành phần thưởng của từng tập. | e2e |
| DET-15 | `/logic?case=<mã vụ>` vào thẳng vụ đó; mã sai thì hiện sổ tay. `/logic?tier=…` vẫn là câu đố cũ. | e2e |
| DET-16 | Bé chạm đồ vật trong phòng để lật từng thẻ. Tìm đủ thẻ thì căn phòng nhường chỗ cho bảng. | e2e |
| DET-17 | Phá án xong thì hiện lời nhận lỗi, 3 mục tiêu, cấp bậc mới (nếu có), nút vụ kế, chơi lại và về sổ tay. Lần đầu được 3 sao ở một vụ thì có rương sticker; tab khác đã được 3 sao thì thôi. | e2e |
| DET-18 | Chơi được trọn vụ bằng bàn phím. Kết quả nằm trong vùng `aria-live`; ô trên bảng đọc được người, giá trị và dấu; phá án xong nút vụ kế nhận focus; vào vụ, mở bảng, chơi lại thì tên vụ nhận focus, chỉ nhầm thì lời của người đó nhận focus. axe không có lỗi serious/critical ở sổ tay, lúc tìm thẻ, lúc điền bảng, lúc chỉ nhầm và lúc xong. | e2e |
| DET-20 | Màn tìm thẻ và màn bảng luôn ghi luật “Everyone is different: no two friends have the same answer.” Thiếu luật này thì thẻ không đủ để chỉ ra một người (Lỗi đã gặp: soát nội dung thấy 11 vụ có nhiều đáp án nếu bé không biết luật). | e2e |
| DET-19 | Ở 1280 × 800, 844 × 390, 390 × 844 và 360 × 640: không cuộn ngang, nút cao rộng ít nhất 44 px, thẻ manh mối luôn thấy được khi đang điền bảng, và không che ô đang điền. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không bảng, cột, biến môi trường hay dịch vụ mới; không cần migration. Bản lưu nằm trong `kid_progress` có sẵn, mã hồ sơ lấy từ
  cookie nên bé này không đọc hay ghi được của bé khác (SAV-07, SAV-12).
- Chỉ lưu số sao và các số ở DET-13. Không gửi tên nhân vật, chữ trên thẻ hay dấu trên bảng.

## Câu hỏi còn mở

- Chưa có câu nào cần chủ dự án quyết trước khi làm.
