# Spec: Sảnh và trang bố mẹ

- **Mã tiền tố:** `HUB`
- **Trạng thái:** đã duyệt (giai đoạn 1); HUB-01 sửa và HUB-04, HUB-05 thêm ở giai đoạn 2; HUB-01, HUB-04, HUB-05 sửa và
  HUB-06..HUB-09 thêm ở giai đoạn 3a (nháp); HUB-10..HUB-12 thêm ở giai đoạn 3b (nháp); HUB-13, HUB-14 thêm ở giai đoạn 3c (nháp)
- **File liên quan:** `app/page.tsx`, `components/Home.tsx`, `app/parents/page.tsx`

## Mục tiêu

Bé thấy ngay hôm nay cần ôn gì và vào game; phụ huynh đọc được hệ thống ghi gì và xóa thế nào.

## Ngoài phạm vi

- Huy hiệu (giai đoạn sau).
- Hiện tầng hay kết quả Memory Match, Science Quiz, Logic Lab, Code Quest, STEM Reading trên sảnh hoặc trang bố mẹ; hiện kết quả Daily Challenge cho bố mẹ. Thẻ Logic Lab, Code Quest và STEM Reading không có huy hiệu.
- Đồng bộ chuỗi ngày hay tầng giữa các máy.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HUB-01 | Khi đã đăng nhập, sảnh chào bé bằng tên, hiện số dạng đến hạn ôn, thẻ Math Dojo dẫn tới `/math`. (Sửa ở giai đoạn 3a: Science Quiz và Daily Challenge không còn "Coming soon", xem HUB-06, HUB-07.) | e2e |
| HUB-02 | Trang `/parents` (tiếng Việt) nói rõ ghi những gì, không ghi IP, giữ bao lâu, cách xóa; trang `/` và `/math` không có liên kết ra trang ngoài. | e2e |
| HUB-03 | Nút "Đổi bé" trên sảnh gọi `POST /api/session/logout` và quay về màn chọn hồ sơ. | e2e |
| HUB-04 | Khi đã đăng nhập, thẻ Memory Match trên sảnh là liên kết `<a href="/memory">` bấm được (cả bằng bàn phím); bấm vào thì tới `/memory`. Sảnh không còn chữ "Coming soon" nào (sửa ở giai đoạn 3a: trước đó còn hai thẻ "Coming soon"). | e2e |
| HUB-05 | Trang `/parents` nói rõ Memory Match ghi gì (chủ đề, tầng, số lượt, số sao, thời gian; không ghi chữ bé nhập) và tầng Memory Match chỉ lưu trên máy. | e2e |
| HUB-06 | Khi đã đăng nhập, thẻ Science Quiz trên sảnh là liên kết `<a href="/science">` bấm được (cả bằng bàn phím); bấm vào thì tới `/science`. | e2e |
| HUB-07 | Khi đã đăng nhập, thẻ Daily Challenge trên sảnh là liên kết `<a href="/daily">` bấm được (cả bằng bàn phím); bấm vào thì tới `/daily`. | e2e |
| HUB-08 | (Sửa 12/2026, MHA-07: sảnh có gọi thêm `GET /api/levels` cho thông báo mở khóa, không phải cho huy hiệu.) Thẻ Daily Challenge hiện huy hiệu đọc từ `kl_daily_<profileId>` trong `localStorage` (DLY-10), theo ngày giờ Nhật hôm nay: `lastDate` là hôm nay thì "Done today ✓"; `lastDate` là hôm qua và `streak` ≥ 1 thì "🔥 N" (N là `streak`) kèm chữ ẩn cho trình đọc màn hình "N day streak"; còn lại (chưa chơi, chuỗi đã đứt, dữ liệu hỏng) thì không có huy hiệu. Huy hiệu không dựa vào màu, và không có request nào ngoài `/api/*`. | e2e |
| HUB-09 | Trang `/parents` nói rõ Science Quiz ghi gì (chủ đề, tầng, vị trí câu, lựa chọn đã chọn, đúng hay sai, thời gian) và Daily Challenge ghi gì (5 kết quả mỗi ngày với loại câu, đáp án dạng số, đúng hay sai, thời gian), rằng không ghi chữ bé nhập tự do, và rằng tầng đã mở của Science Quiz, chuỗi ngày và kỷ lục của Daily Challenge chỉ lưu trên máy (xóa dữ liệu trình duyệt thì mất), không gửi lên máy chủ. | e2e |
| HUB-10 | Khi đã đăng nhập, thẻ Logic Lab trên sảnh là liên kết `<a href="/logic">` bấm được (cả bằng bàn phím), tên có chữ "Logic Lab"; bấm vào thì tới `/logic`. Sảnh vẫn không có chữ "Coming soon". | e2e |
| HUB-11 | Khi đã đăng nhập, thẻ Code Quest trên sảnh là liên kết `<a href="/code">` bấm được (cả bằng bàn phím), tên có chữ "Code Quest"; bấm vào thì tới `/code`. | e2e |
| HUB-12 | Trang `/parents` nói rõ Logic Lab ghi gì (mỗi câu đố một kết quả: tầng, số lần kiểm tra, có dùng gợi ý hay không, đúng hay đã xem đáp án, thời gian) và Code Quest ghi gì (mỗi câu một kết quả: tầng, ô bé chọn, thứ tự câu, đúng hay sai, thời gian), rằng không ghi chữ bé nhập tự do, và rằng tầng đã mở và số sao của hai game này chỉ lưu trên máy (xóa dữ liệu trình duyệt thì mất), không gửi lên máy chủ. | e2e |
| HUB-13 | Khi đã đăng nhập, thẻ STEM Reading trên sảnh là liên kết `<a href="/reading">` bấm được (cả bằng bàn phím), tên có chữ "STEM Reading"; bấm vào thì tới `/reading`. Sảnh vẫn không có chữ "Coming soon". | e2e |
| HUB-14 | (Sửa ở giai đoạn Expert, xem EXP-41: mức B1, B2 hoặc B3; nhắc tầng Expert.) Trang `/parents` nói rõ STEM Reading ghi gì (mỗi đoạn văn bốn kết quả: chủ đề, mức B1 hoặc B2, loại câu, vị trí đoạn và câu, lựa chọn đã chọn, đúng hay sai, thời gian; không ghi chữ bé nhập, không ghi nội dung đoạn văn), và rằng mức đã mở, số sao và danh sách đoạn đã đọc chỉ lưu trên máy (xóa dữ liệu trình duyệt thì mất, và bé có thể gặp lại đoạn đã đọc), không gửi lên máy chủ. | e2e |

## Bảo mật và dữ liệu cá nhân

Sảnh lấy tên bé qua `/api/me` sau khi đăng nhập; trang tĩnh không chứa tên. Thẻ game là liên kết nội bộ. Thẻ Logic Lab, Code Quest và STEM Reading cũng chỉ là liên kết nội bộ,
không đọc dữ liệu nào. Huy hiệu Daily chỉ đọc `localStorage` của máy, không gọi thêm API và không chứa tên bé (SEC-10). Trang `/parents` vẫn không có liên
kết ra ngoài.

## Câu hỏi còn mở

- Đã quyết: sảnh không còn chữ "Coming soon" (giai đoạn 3a); các tiêu chí của giai đoạn 2 nói "hai chữ Coming soon" nay
  không còn đúng, test-writer sửa test HUB-01 và HUB-04 theo bản mới.
- Đã quyết: khi hôm nay đã chơi thì chỉ hiện "Done today ✓", không hiện thêm chuỗi, cho gọn.
