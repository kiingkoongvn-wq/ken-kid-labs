# Spec: Test bấm loạn và chữ dài nhất

## Bối cảnh

Nhiều lỗi giao diện trong sổ bài học (BH-16, BH-26, BH-31, BH-33, BH-36, BH-37) có chung một kiểu: test chỉ đo màn hình ở một trạng thái, với chữ ngắn.
Bộ test này bấm ngẫu nhiên như một em bé, ở mọi trang, và sau mỗi lần bấm kiểm các luật chung.

- Test: `tests/e2e/pha-thu.spec.js`. Danh sách trang: `tests/e2e/pages.js`.
- Một **hạt giống** luôn cho đúng một chuỗi bấm nên lỗi nào cũng chạy lại được:
  `PHA_SEED=7 PHA_STEPS=80 npm run test:e2e:local -- tests/e2e/pha-thu.spec.js`.

## Tiêu chí chấp nhận

| Mã | Tiêu chí | Test |
|---|---|---|
| PHA-01 | Bấm ngẫu nhiên thì trang không cuộn ngang, không có lỗi JavaScript, không gọi ra ngoài | e2e |
| PHA-02 | Nút đi tiếp (Next, Continue, Keep going, Finish, Play again, Câu tiếp) đang bấm được thì nằm trọn trong màn hình | e2e |
| PHA-03 | Luôn còn ít nhất một nút hay liên kết để bấm, bé không bị kẹt | e2e |
| PHA-04 | Biệt danh, tên nhân vật và tên anh hùng dài nhất được phép, toàn chữ W không khoảng trắng, không làm trang nào cuộn ngang ở 360 × 640 và máy tính | e2e |
| PHA-05 | Mọi `page.tsx` trong `app/` đều có trong danh sách trang của bộ test này; thêm trang mà quên thì đỏ | unit |
| PHA-06 | Lỗi đã gặp (CI, phông rộng hơn máy viết code): ở phòng chờ đấu 2 người, tên dài nhất phải xuống dòng và trang không cuộn ngang ở 360 × 640 kể cả khi phông chữ rộng hơn. | e2e |

## Ngoài phạm vi

- Không kiểm đáp án đúng hay sai, chỉ kiểm trang không hỏng.
- Trang của bố mẹ (`/admin`, `/bo-me`) do máy chủ dựng nên không nằm trong bộ này.
- Mỗi PR chỉ chạy một hạt giống. Muốn tìm sâu thì đổi hạt giống; agent phá thử làm việc đó.
