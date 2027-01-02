# Spec: Giao diện điện thoại và máy tính cho mọi game

- **Mã tiền tố:** `GDN`
- **Trạng thái:** đã làm xong
- **File liên quan:** `components/GameShell.tsx`, `components/*.tsx` của từng game, `app/globals.css`, `tests/e2e/giao-dien.spec.js`

## Mục tiêu

Lỗi đã gặp (rà 26/12/2026): 8 game xếp mọi thứ thành một cột hẹp 576 px. Máy tính bỏ trống nửa màn hình mà bé vẫn phải
cuộn; điện thoại xoay ngang phải cuộn 2–8 màn hình cho một câu; điện thoại dọc phải cuộn mới thấy nút gửi hay manh mối.
Mỗi game cần bố cục riêng cho điện thoại dọc, điện thoại ngang và máy tính, để đề bài và chỗ trả lời cùng nằm trước mắt bé.

## Ngoài phạm vi

- Brain Battle (đã có bố cục riêng, BTL-18, BTL-20, BTL-30), sảnh (HUB-15..HUB-19 trong `specs/hub.md`), trang bố mẹ, trang tiến độ và lịch sử.
- Luật chơi, câu hỏi, điểm, sao, dữ liệu gửi lên máy chủ: không đổi.

## Quy ước

- **Màn rộng:** rộng từ 900 px, hoặc điện thoại xoay ngang (rộng từ 640 px, cao tối đa 500 px). Màn khác là một cột.
- `data-testid="play-left"` là cột đề bài, `data-testid="play-right"` là cột trả lời.
- Cỡ đo: máy tính 1280 × 800, laptop 1366 × 650, máy tính bảng 820 × 1180, điện thoại 390 × 844 và 360 × 640, xoay ngang 844 × 390.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| GDN-01 | Khi chơi Math, Science, Daily, Reading, Logic, Code, Memory, Quái Vật Tiếng Việt hoặc khởi động 百ます trên máy tính hay điện thoại xoay ngang thì đề bài ở cột trái, chỗ trả lời ở cột phải, hai cột không đè nhau và cùng dùng ít nhất 75% bề ngang (tối đa 1152 px). | e2e |
| GDN-02 | Khi chơi trên điện thoại dọc hay máy tính bảng dọc thì các game đó là một cột: chỗ trả lời nằm dưới đề bài. | e2e |
| GDN-03 | Trên 1280 × 800, 1366 × 650 và 844 × 390, khi vào một câu Math, Science, Daily hay một bàn Memory thì đề bài, mọi lựa chọn (hay bàn phím, thẻ) và nút gửi đều nằm trọn trong màn hình, không phải cuộn. | e2e |
| GDN-04 | Trên 390 × 844, một câu Math hai ô và một câu Science nằm trọn trong màn hình, kể cả nút gửi; nút Skip và Hint cùng một hàng. | e2e |
| GDN-05 | Khi đã kiểm tra một bước Math thì bàn phím số ẩn đi, nút Next nằm trong màn hình ở mọi cỡ; sang bước sau bàn phím hiện lại. | e2e |
| GDN-06 | Trong Logic Lab, khi cuộn tới người cuối cùng thì khung manh mối vẫn nằm trên màn hình, không che nút đang chọn; manh mối dài thì khung tự cuộn, dùng được bằng bàn phím. | e2e |
| GDN-07 | Trong Code Quest, sau khi Check trên 1280 × 800, 844 × 390 và 390 × 844, nút Next nằm trong màn hình; khi bấm Step thì ô có robot vẫn nằm trong màn hình cùng nút Step. | e2e |
| GDN-08 | Trong Reading ở màn rộng, khi cuộn tới cuối đoạn văn thì câu hỏi và các lựa chọn vẫn nằm trên màn hình; trả lời xong thì nút Next cũng vậy. | e2e |
| GDN-09 | Trên 1280 × 800, màn chọn của Science, Reading, Logic, Code có ít nhất 2 cột, Memory ít nhất 3 cột, Sổ sticker ít nhất 5 cột, và không phải cuộn. | e2e |
| GDN-10 | Trong Quái Vật Tiếng Việt trên 1280 × 800 và 844 × 390, cảnh đánh nhau và câu hỏi cùng các lựa chọn nằm trọn trong màn hình. | e2e |
| GDN-11 | Ở mọi cỡ đo, màn chọn và màn chơi của các game này không cuộn ngang; mọi nút và liên kết về sảnh cao rộng ít nhất 44 px; axe không có lỗi serious/critical. | e2e |
| GDN-12 | Khi bé vừa có kết quả trên 1280 × 800, 390 × 844, 360 × 640 hay 844 × 390 thì trang tự cuộn vừa đủ: mở rương ở Code Quest thì nút Next, trả lời sai ở Quái Vật Tiếng Việt thì nút "Câu tiếp", giải xong Logic Lab thì khung chúc mừng nằm trong màn hình (Memory cũng vậy). Tầng có rương thì ưu tiên rương (STK-14). Khi Logic Lab đã xong thì khung manh mối thôi bám theo màn hình. | e2e |
| GDN-13 | Lỗi đã gặp (BH-21): cỡ khung tính theo `dvh` thì phóng to thu nhỏ khi thanh địa chỉ điện thoại ẩn hiện. Khung cảnh, khung manh mối, cột trả lời và thẻ Memory chỉ dùng `svh`. | unit |
| GDN-14 | Lỗi đã gặp (PHA-02): khởi động 百ます trên 360 × 640 thì nút "Next square" nằm dưới mép màn hình. Trên 360 × 640, 390 × 844 và 1366 × 650, ô đang làm, phép tính, bàn phím và nút Next cùng nằm trong màn hình, ở ô đầu, ô giữa và ô cuối; thiếu chỗ thì chỉ lưới cuộn, hàng số trên cùng của lưới vẫn thấy. | e2e |
| GDN-15 | Lỗi đã gặp (PHA-02 và review giao diện): trên 360 × 640, sai một câu rồi đúng câu sau thì khung động viên đẩy nút Next khỏi màn ở Science, Math gõ phím và Daily. Ở Math, Daily, Science, Reading và Code, sau câu sai và sau câu đúng có khung động viên, nút Next nằm trọn trong màn ở 360 × 640 và 390 × 844. | e2e |
| GDN-16 | Lỗi đã gặp (CI): ở Code Quest, bấm Step ngay sau khi kiểm thì lượt cuộn tới nút Next chạy sau đó kéo robot khỏi màn. Bé đã bấm, gõ phím hay cuộn thì không tự cuộn nữa. Trên 844 × 390 và 390 × 844, bấm Step ngay sau Check rồi chờ 0,7 giây thì robot vẫn trong màn hình. | e2e |

## Bảo mật và dữ liệu cá nhân

Không đọc, ghi hay gửi thêm dữ liệu nào.

## Câu hỏi còn mở

- Không có.
