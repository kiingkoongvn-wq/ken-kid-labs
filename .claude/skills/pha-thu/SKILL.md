---
name: pha-thu
description: Dùng khi chủ dự án muốn tìm cách phá Kids Lab để tìm lỗi, hoặc khi preflight nhắc chạy agent phá thử trước khi merge PR đụng đăng nhập, dữ liệu của bé hay thêm trò chơi. Mở sân tập, cho ba agent phá, rồi sửa lỗi theo đúng quy trình.
---

# Phá thử Kids Lab

Chỉ phá sân tập trong máy này (`scripts/san-tap.mjs`), không bao giờ phá trang thật. Spec: `specs/agent-pha.md`. Chỉ chạy ở máy không có khóa của trang thật trong biến môi trường, vì agent dùng chung shell.

1. **Mở sân**, mỗi agent một sân, chạy nền: `npm run san-tap -- pha-bao-mat`, tương tự với `pha-tro-choi` và `pha-du-lieu`. Địa chỉ và tài khoản giả
   nằm trong `.san-tap/<tên>.json`. Build một lần trước (`npx next build`) để ba sân không build đè nhau.
2. **Cho phá.** Chủ dự án yêu cầu thì chạy cả ba. Theo PR thì chỉ chạy agent hợp với phần đã đổi. Đưa cho agent đường dẫn file JSON của nó
   và phần cần phá.
3. **Tự chạy lại** từng lỗi agent báo. Chỉ tính lỗi chạy lại được; không ra thì bỏ và nói rõ là đã bỏ.
4. **Phân loại.** Lỗi rõ thì sửa. Thứ làm đổi cách chơi, luật tính điểm hay dữ liệu đang có thì hỏi chủ dự án trước.
5. **Sửa** theo skill `lam-tinh-nang`: spec, test đỏ (ưu tiên `tests/st/` khi cần cơ sở dữ liệu thật), rồi code. Ghi bài học bằng skill
   `rut-kinh-nghiem`. Cách phá nào đáng giữ thì đưa vào `tests/st/` hay `tests/e2e/pha-thu.spec.js` để lần sau máy tự làm.
6. **Phá lại** đúng chỗ vừa sửa. Tối đa 2 lượt; còn lỗi sau lượt 2 thì báo chủ dự án, không chạy thêm.
7. **Đóng sân** (chỉ tiến trình mình mở) và báo: đã thử gì, lỗi nào đã sửa, lỗi nào chờ quyết định.

Repo công khai: lỗ hổng chưa vá chỉ báo riêng cho chủ dự án, không viết vào PR, issue hay commit trước khi bản vá đã lên trang thật.
