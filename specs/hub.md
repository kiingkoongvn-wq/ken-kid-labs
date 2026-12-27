# Spec: Sảnh và trang bố mẹ

- **Mã tiền tố:** `HUB`
- **Trạng thái:** đã duyệt (giai đoạn 1); HUB-01 sửa và HUB-04, HUB-05 thêm ở giai đoạn 2; HUB-01, HUB-04, HUB-05 sửa và
  HUB-06..HUB-09 thêm ở giai đoạn 3a (nháp); HUB-10..HUB-12 thêm ở giai đoạn 3b (nháp); HUB-13, HUB-14 thêm ở giai đoạn 3c (nháp);
  HUB-15..HUB-19 thêm 12/2026 (bố cục máy tính và điện thoại)
- **File liên quan:** `app/page.tsx`, `components/Home.tsx`, `components/HubArt.tsx`, `app/parents/page.tsx`, `tests/e2e/sanh.spec.js`

## Mục tiêu

Bé thấy ngay hôm nay cần ôn gì và vào game; phụ huynh đọc được hệ thống ghi gì và xóa thế nào.

Lỗi đã gặp (26/12/2026): sảnh xếp 12 thẻ thành một cột hẹp 576 px, máy tính bỏ trống hơn nửa màn hình mà vẫn phải cuộn
2–3 màn, điện thoại cuộn khoảng 2 màn mới thấy game cuối (HUB-15..HUB-19). "Màn rộng" và cỡ đo theo `specs/giao-dien.md`.

## Ngoài phạm vi

- Huy hiệu (giai đoạn sau).
- Hiện tầng hay kết quả Memory Match, Science Quiz, Logic Lab, Code Quest, STEM Reading trên sảnh hoặc trang bố mẹ; hiện kết quả Daily Challenge cho bố mẹ. Thẻ Logic Lab, Code Quest và STEM Reading không có huy hiệu.
- Đồng bộ chuỗi ngày hay tầng giữa các máy.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| HUB-01 | Khi đã đăng nhập, sảnh chào bé bằng tên, hiện số dạng đến hạn ôn, thẻ Math Dojo dẫn tới `/math`. (Sửa ở giai đoạn 3a: Science Quiz và Daily Challenge không còn "Coming soon", xem HUB-06, HUB-07.) | e2e |
| HUB-02 | (Sửa 12/2026, AUD-10: nay có ghi IP và trình duyệt.) Trang `/parents` (tiếng Việt) nói rõ ghi những gì, có ghi IP và trình duyệt, giữ bao lâu, cách xóa; trang `/` và `/math` không có liên kết ra trang ngoài. | e2e |
| HUB-03 | Nút "Đổi bé" trên sảnh gọi `POST /api/session/logout` và quay về màn chọn hồ sơ. | e2e |
| HUB-04 | Khi đã đăng nhập, thẻ Memory Match trên sảnh là liên kết `<a href="/memory">` bấm được (cả bằng bàn phím); bấm vào thì tới `/memory`. Sảnh không còn chữ "Coming soon" nào (sửa ở giai đoạn 3a: trước đó còn hai thẻ "Coming soon"). | e2e |
| HUB-05 | (Sửa 12/2026, SAV-17: phần tiến độ nay lưu ở máy chủ.) Trang `/parents` nói rõ Memory Match ghi gì (chủ đề, tầng, số lượt, số sao, thời gian; không ghi chữ bé nhập) và tầng, số sao của mọi trò được lưu trên máy chủ. | e2e |
| HUB-06 | Khi đã đăng nhập, thẻ Science Quiz trên sảnh là liên kết `<a href="/science">` bấm được (cả bằng bàn phím); bấm vào thì tới `/science`. | e2e |
| HUB-07 | Khi đã đăng nhập, thẻ Daily Challenge trên sảnh là liên kết `<a href="/daily">` bấm được (cả bằng bàn phím); bấm vào thì tới `/daily`. | e2e |
| HUB-08 | (Sửa 12/2026, SAV-11: sảnh đồng bộ tiến độ qua `/api/save` trước khi hiện, không phải cho riêng huy hiệu.) (Sửa 12/2026, MHA-07: sảnh có gọi thêm `GET /api/levels` cho thông báo mở khóa, không phải cho huy hiệu.) Thẻ Daily Challenge hiện huy hiệu đọc từ `kl_daily_<profileId>` trong `localStorage` (DLY-10), theo ngày giờ Nhật hôm nay: `lastDate` là hôm nay thì "Done today ✓"; `lastDate` là hôm qua và `streak` ≥ 1 thì "🔥 N" (N là `streak`) kèm chữ ẩn cho trình đọc màn hình "N day streak"; còn lại (chưa chơi, chuỗi đã đứt, dữ liệu hỏng) thì không có huy hiệu. Huy hiệu không dựa vào màu, và không có request nào ngoài `/api/*`. | e2e |
| HUB-09 | (Sửa 12/2026, SAV-17: phần tiến độ nay lưu ở máy chủ.) Trang `/parents` nói rõ Science Quiz ghi gì (chủ đề, tầng, vị trí câu, lựa chọn đã chọn, đúng hay sai, thời gian) và Daily Challenge ghi gì (5 kết quả mỗi ngày với loại câu, đáp án dạng số, đúng hay sai, thời gian), rằng không ghi chữ bé nhập tự do, và rằng tầng đã mở của Science Quiz, chuỗi ngày và kỷ lục của Daily Challenge được lưu trên máy chủ, đổi máy vẫn chơi tiếp được. | e2e |
| HUB-10 | Khi đã đăng nhập, thẻ Logic Lab trên sảnh là liên kết `<a href="/logic">` bấm được (cả bằng bàn phím), tên có chữ "Logic Lab"; bấm vào thì tới `/logic`. Sảnh vẫn không có chữ "Coming soon". | e2e |
| HUB-11 | Khi đã đăng nhập, thẻ Code Quest trên sảnh là liên kết `<a href="/code">` bấm được (cả bằng bàn phím), tên có chữ "Code Quest"; bấm vào thì tới `/code`. | e2e |
| HUB-12 | (Sửa 12/2026, SAV-17: phần tiến độ nay lưu ở máy chủ.) Trang `/parents` nói rõ Logic Lab ghi gì (mỗi câu đố một kết quả: tầng, số lần kiểm tra, có dùng gợi ý hay không, đúng hay đã xem đáp án, thời gian) và Code Quest ghi gì (mỗi câu một kết quả: tầng, ô bé chọn, thứ tự câu, đúng hay sai, thời gian), rằng không ghi chữ bé nhập tự do, và rằng tầng đã mở và số sao được lưu trên máy chủ, đổi máy vẫn chơi tiếp được. | e2e |
| HUB-13 | Khi đã đăng nhập, thẻ STEM Reading trên sảnh là liên kết `<a href="/reading">` bấm được (cả bằng bàn phím), tên có chữ "STEM Reading"; bấm vào thì tới `/reading`. Sảnh vẫn không có chữ "Coming soon". | e2e |
| HUB-14 | (Sửa 12/2026, SAV-17: phần tiến độ nay lưu ở máy chủ.) (Sửa ở giai đoạn Expert, xem EXP-41: mức B1, B2 hoặc B3; nhắc tầng Expert.) Trang `/parents` nói rõ STEM Reading ghi gì (mỗi đoạn văn bốn kết quả: chủ đề, mức B1 hoặc B2, loại câu, vị trí đoạn và câu, lựa chọn đã chọn, đúng hay sai, thời gian; không ghi chữ bé nhập, không ghi nội dung đoạn văn), và rằng mức đã mở, số sao và danh sách đoạn đã đọc được lưu trên máy chủ, đổi máy vẫn chơi tiếp được. | e2e |
| HUB-15 | Trên 1280 × 800 và 1366 × 650, sảnh xếp 9 thẻ game thành lưới 3 cột, dùng ít nhất 75% bề ngang (tối đa 1152 px); lời chào, 9 thẻ game, My History, My Progress, Sticker book, "Switch player" và "For parents" đều nằm trong màn hình, không phải cuộn. Điện thoại xoay ngang 844 × 390 cũng 3 cột và thấy đủ 9 thẻ game. Có 3 thông báo mở khóa (MHA-07) thì trên 1280 × 800 và 1366 × 650 chúng xếp một hàng ngang, vẫn thấy đủ 9 thẻ; ở điện thoại thông báo xếp chồng và được phép đẩy thẻ xuống cho tới khi bé đóng. | e2e |
| HUB-16 | (Câu mô tả từng game và chữ Nhật dưới My History, My Progress, Sticker book ẩn trên điện thoại cho gọn.) Trên 390 × 844, thẻ Daily Challenge đứng đầu và rộng cả hàng, 8 game còn lại xếp 2 cột, cả trang không phải cuộn; máy tính bảng 820 × 1180 không phải cuộn; 360 × 640 cả trang không quá 1,5 màn hình. | e2e |
| HUB-17 | Ở mọi cỡ đo, thêm 320 × 568 và 667 × 375, các màn của trang đầu (đăng nhập Google, mã gia đình, chọn hồ sơ, PIN, sảnh có hay không có huy hiệu Daily) không cuộn ngang, mọi nút và liên kết cao rộng ít nhất 44 px, chữ trong thẻ từ 14 px, không bị cắt hay đè lên hình, axe không có lỗi serious/critical; tên dài 20 chữ viết liền cũng vậy. | e2e |
| HUB-18 | Trên 1280 × 800, 844 × 390 và 390 × 844: nút đăng nhập Google, hai hồ sơ ở màn chọn, bàn phím số và nút Start ở màn PIN nằm trong màn hình, không phải cuộn. | e2e |
| HUB-19 | Mỗi thẻ game có một hình vẽ riêng; hình ẩn với trình đọc màn hình, không tải ảnh hay tài nguyên nào. | e2e |

## Bảo mật và dữ liệu cá nhân

Sảnh lấy tên bé qua `/api/me` sau khi đăng nhập; trang tĩnh không chứa tên. Thẻ game là liên kết nội bộ. Thẻ Logic Lab, Code Quest và STEM Reading cũng chỉ là liên kết nội bộ,
không đọc dữ liệu nào. Huy hiệu Daily chỉ đọc `localStorage` của máy, không gọi thêm API và không chứa tên bé (SEC-10). Trang `/parents` vẫn không có liên
kết ra ngoài.

## Câu hỏi còn mở

- Đã quyết: sảnh không còn chữ "Coming soon" (giai đoạn 3a); các tiêu chí của giai đoạn 2 nói "hai chữ Coming soon" nay
  không còn đúng, test-writer sửa test HUB-01 và HUB-04 theo bản mới.
- Đã quyết: khi hôm nay đã chơi thì chỉ hiện "Done today ✓", không hiện thêm chuỗi, cho gọn.
