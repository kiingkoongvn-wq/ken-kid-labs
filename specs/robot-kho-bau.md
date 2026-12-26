# Spec: Code Quest, "Robot đi cứu kho báu" (bé tự viết lệnh)

- **Mã tiền tố:** `RBT`
- **Trạng thái:** đã duyệt hướng làm ngày 26/12/2026 (thẻ chọn "Đổi cả hai, Code Quest trước"), chờ duyệt khi merge
- **File liên quan:** `lib/game/robot.ts`, `lib/game/robotStages.ts`, `components/CodeQuest.tsx`, `components/robot/*.tsx`,
  `lib/game/save.ts`, `lib/server/save.ts`

## Mục tiêu

Code Quest cũ chỉ cho bé đọc chương trình rồi đoán robot dừng ở đâu nên ít bé chơi. Bản mới cho bé tự ghép khối lệnh, bấm Run
và xem robot chạy tới kho báu. Chạy sai thì sửa rồi chạy lại ngay, không mất gì.

## Ngoài phạm vi

- Kéo thả khối lệnh: bé chạm nút để thêm, chạm vào khối để chọn chỗ chèn.
- Bé tự vẽ màn chơi, chia sẻ màn, bảng xếp hạng, âm thanh.
- Bố mẹ chọn level bắt đầu cho từng bé (việc riêng). Logic Lab (làm ở pull request sau).

## Quy ước

- **32 màn, 4 vùng, mỗi vùng 8 màn.** Mã màn là `<vùng>-<số>`, ví dụ `2-3`. Vùng 1 chỉ có Move, Turn left, Turn right; vùng 2 thêm
  Repeat; vùng 3 thêm If wall; vùng 4 dùng tất cả, lồng nhau.
- Bản đồ: tường, băng, nút, cửa, kim cương, rương. Robot vào **băng** thì trượt tiếp tới khi hết băng hoặc bị chặn. Bước vào
  **nút** thì mọi **cửa** mở; cửa đóng chặn như tường.
- **Số khối** đếm mọi khối bé đặt: một Move là 1, một Repeat là 1, một If là 1, cộng các khối bên trong.

## Tiêu chí chấp nhận

### Luật chơi

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RBT-01 | Có đúng 32 màn. Mỗi màn có một robot, một rương, 1–3 kim cương, lưới rộng tối đa 9 ô, cao tối đa 7 ô, tên và gợi ý bằng tiếng Anh; không có hai bản đồ giống nhau. | unit |
| RBT-02 | Lời giải mẫu của mọi màn chỉ dùng khối của vùng đó và được 3 sao, nên màn nào cũng giải được trọn vẹn. | unit |
| RBT-03 | Vùng 1: số khối mục tiêu đúng bằng số lệnh ít nhất để lấy đủ kim cương và tới rương. Vùng 2–4: số khối mục tiêu nhỏ hơn số lệnh ít nhất khi không dùng Repeat, nên sao thứ ba cần vòng lặp. | unit |
| RBT-04 | Robot đi, quay, bị tường hay mép lưới chặn thì đứng yên và chương trình chạy tiếp; nhặt kim cương khi đi qua; vào ô rương thì dừng ngay và thắng. | unit |
| RBT-05 | Băng trượt tới hết băng hoặc bị chặn, nhặt kim cương trên đường; nút mở mọi cửa; cửa đóng là tường với cả Move và If wall. | unit |
| RBT-06 | Repeat nhận 2–12 lần và lồng nhau được; If wall chọn nhánh theo ô phía trước lúc chạy tới. Khối rỗng không gây lỗi. Chương trình rất dài dừng sau 400 bước, không treo. | unit |
| RBT-07 | Ba sao, ba mục tiêu: tới rương, nhặt đủ kim cương, dùng không quá số khối mục tiêu. Không tới rương thì 0 sao. Cả hai mục tiêu sau tính riêng. | unit |
| RBT-08 | Ghép khối: thêm tại con trỏ; thêm Repeat hay If thì con trỏ vào trong khối; xóa Repeat hay If thì khối bên trong còn lại; tối đa 40 khối; mọi thao tác đều cho chương trình chạy được. | unit |

### Tiến độ và dữ liệu

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RBT-09 | Sao tốt nhất từng màn và trang phục robot lưu ở `kl_robot_<mã hồ sơ>`, sao chỉ tăng; dữ liệu hỏng về mặc định; bộ nhớ bị chặn vẫn chơi được. Mở hai tab thì sao được ở tab này không xóa sao của tab kia. | unit |
| RBT-10 | Có 6 trang phục, mở ở 0, 8, 20, 36, 56, 80 sao. Chưa đủ sao thì không mặc được, kể cả khi sửa dữ liệu. | unit |
| RBT-11 | Sao và trang phục theo bé sang máy khác: gộp lấy sao cao hơn, trang phục lấy bên vừa đổi. Tiến độ Code Quest cũ giữ nguyên. | unit |
| RBT-12 | Trang mở từ trước bản này gửi bản lưu không có mục `robot` thì máy chủ giữ nguyên mục đang lưu. | unit |
| RBT-13 | Khi tới rương lần đầu hoặc được nhiều sao hơn trước thì gửi đúng một kết quả: `game` `code`, `skill` theo vùng (`code.basic`, `code.loop`, `code.cond`, `code.expert`), `template` `code.q<vùng>`, `tier` là vùng, `params` chỉ gồm số `{ s, stars, runs, blocks }`, `correct` true, `hint_used`. Chạy chưa tới rương thì không gửi gì, để bé thoải mái thử. Chơi lại mà không thêm sao thì không gửi. Máy chủ nhận mọi kết quả này. | unit, e2e |

### Giao diện

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| RBT-14 | `/code` hiện 4 vùng, mỗi vùng 8 màn kèm số sao, tổng số sao, và màn nên chơi tiếp. Mọi màn bấm được. Bốn nút "Tier …" của cách chơi đoán cũ thành màn thưởng của từng vùng. | e2e |
| RBT-15 | `/code?stage=<mã màn>` vào thẳng màn đó; mã sai thì hiện bản đồ vùng. | e2e |
| RBT-16 | Bé ghép khối bằng chạm hoặc bàn phím rồi bấm Run: robot chạy từng bước, khối đang chạy sáng lên. Tới rương thì hiện 3 mục tiêu đạt hay chưa, nút màn kế, chơi lại và về bản đồ. | e2e |
| RBT-17 | Chạy xong mà chưa tới rương thì báo robot dừng ở đâu, chương trình còn nguyên để sửa và chạy lại. Có nút Stop khi đang chạy. | e2e |
| RBT-18 | Sau 2 lần chạy chưa tới thì có nút Hint, bấm thì hiện gợi ý của màn. Dùng gợi ý không mất sao. | e2e |
| RBT-19 | Bản đồ có mô tả bằng chữ cho trình đọc màn hình (vị trí robot, rương, kim cương), kết quả nằm trong vùng `aria-live`; khi thắng nút màn kế nhận focus. axe không có lỗi serious/critical ở bản đồ vùng, màn chơi, lúc robot đang chạy và màn thắng. | e2e |
| RBT-20 | Ở 1280 × 800, 844 × 390, 390 × 844 và 360 × 640: không cuộn ngang, nút cao rộng ít nhất 44 px, và bản đồ cùng nút Run nằm trong màn hình lúc vào màn và sau khi ghép nhiều khối. Khung lệnh không bị hàng nút che, khối đang chạy luôn thấy được trong khung. | e2e |
| RBT-21 | Bé chọn trang phục đã mở trên `/code`, robot trong màn chơi mặc đúng bộ đó. Bộ chưa mở ghi số sao cần có. | e2e |
| RBT-22 | Lần đầu được 3 sao ở một màn (mọi vùng) thì hiện rương sticker; chơi lại màn đã 3 sao thì không. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không bảng, cột, biến môi trường hay dịch vụ mới; không cần migration. Bản lưu nằm trong `kid_progress` có sẵn, mã hồ sơ lấy từ
  cookie nên bé này không đọc hay ghi được của bé khác (SAV-07, SAV-12).
- Chỉ lưu số sao, số thứ tự trang phục và các số ở RBT-13. Chương trình bé viết không gửi đi. Không có chữ tự do.
- Chương trình chạy trên cấu trúc dữ liệu, không dùng `eval`.

## Câu hỏi còn mở

- Tỷ lệ đúng của Lập trình trong trang bố mẹ sẽ cao vì chỉ ghi khi bé giải được. Số lần chạy (`runs`) đã được lưu để sau này
  hiển thị nếu cần.
