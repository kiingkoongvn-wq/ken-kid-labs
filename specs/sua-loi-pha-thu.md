# Spec: Sửa các lỗi ba agent phá thử tìm ra (29/12/2026)

- **Mã tiền tố:** `SLP`
- **Trạng thái:** đã làm xong
- **Nguồn:** lượt phá đầu tiên trên sân tập (`agent-pha.md`). Mọi lỗi dưới đây đều chạy lại được trước khi sửa.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SLP-01 | Hai tab, tab kia đã đổi sang bé khác: `PUT /api/spelling` và `POST /api/stickers` gửi kèm `id` của bé đang chơi, khác cookie → 409, không ghi gì. Không có `id` (trang mở từ trước) thì chạy như cũ. Trang luôn gửi `id` | unit, e2e |
| SLP-02 | Máy chạy nhanh vài ngày lưu Daily: chuỗi ngày trên máy chủ không bị ghi thành 1, cả ở những ngày sau, và không tự tăng khi bé không chơi (sửa SAV-05). Trang lấy giờ của máy chủ để tính ngày, hỏi lại lúc bấm Start, và bỏ bản Daily ở tương lai còn trên máy | unit, e2e |
| SLP-03 | Lô kết quả bị từ chối (400) vì một dòng hỏng thì chỉ mất dòng hỏng, các dòng khác vẫn được ghi. Đồng hồ bị chỉnh lùi giữa bài thì thời gian làm bài là 0, không âm | unit, e2e |
| SLP-04 | Trang Daily mở từ hôm qua: bấm Start thì lấy ngày, đề và chuỗi của hôm nay. Màn kết quả của hôm qua có nút chơi bài hôm nay ở trên cùng, không còn ghi "Come back tomorrow", và chuỗi đúng đếm lại từ 0 | e2e |
| SLP-05 | Mở rương lúc mất mạng trên máy mới: có mạng lại, mở Sổ sticker thì tổng trên máy chủ tăng đúng 1. Có mạng thì rương hiện đúng số bé đang có, không ghi "mới" với sticker đã có ở máy khác | unit, e2e |
| SLP-06 | Gửi lại lô Math của hôm trước (mất phản hồi) thì lịch ôn không đổi. Dạng chưa có lịch ôn thì vẫn được tạo | unit |
| SLP-07 | Quái Vật: quái hết máu thì sao, xu và thẻ được ghi ngay, kể cả khi bé rời trang lúc rương còn mở; không cộng hai lần | e2e |
| SLP-08 | Lưới đáp án không nhận bấm trong 0,3 giây đầu của câu mới, nên bấm đúp "Next" không trả lời luôn câu sau (Science, Reading, Daily, Math chọn đáp án), kể cả khi câu hỏi lại y hệt câu vừa sai. Màn "Chiến thắng!" của Quái Vật cũng vậy, nên bấm đúp "Câu tiếp" không bỏ qua phần thưởng | e2e |
| SLP-09 | Mở Daily ở hai tab: chỉ tab xong trước được tính, xu cộng một lần, kết quả gửi một lần, rương không hiện ở tab sau. Bài hôm qua xong sau bài hôm nay thì không ghi lùi ngày | e2e |
| SLP-10 | Trận Quái Vật đang mở mà Daily ở tab khác vừa cộng xu: thắng trận thì có đủ cả hai khoản | e2e |

## Giới hạn

- Hai **máy** khác nhau cùng thêm xu thì vẫn lấy số lớn hơn (MHA-21).
- SLP-05: máy chủ đã ghi sticker mà phản hồi bị mất thì bé được dư một cái. Chấp nhận, vì chống trùng cần thêm bảng.
- SLP-02: bản Daily hỏng do trang cũ ghi trước khi cập nhật vẫn có thể thắng chuỗi thật, nếu bé mở lại đúng vào ngày ghi trong bản đó.
- SLP-06: máy chủ ghi kết quả xong rồi hỏng đúng ở bước lịch ôn, và máy bé gửi lại sang ngày khác, thì câu sai đó không đưa dạng bài về mức 1.
- SLP-05: trang bị đóng đúng lúc đang gửi trên máy mới thì lượt đó vẫn có thể mất.
