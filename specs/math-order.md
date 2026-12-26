# Spec: Math Dojo, khởi động một lần mỗi ngày, bài mới lên trước, dễ trước khó sau

- **Mã tiền tố:** `MDO`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/plan.ts`, `components/MathDojo.tsx`. Dựa trên [math-dojo.md](math-dojo.md) (MTH-07, MTH-08, MTH-09, MTH-17) và [sqrt.md](sqrt.md) (SQR-05).

## Mục tiêu (Le Thuy yêu cầu 13/12/2026)

1. Khởi động 百ます chỉ hiện lần đầu mỗi ngày (giờ Nhật); lần mở thứ hai trong cùng ngày vào thẳng bài học.
2. Phần toán mới thêm vào (hiện là ba dạng 平方根) được đưa lên chơi trước cho thú vị, trước cả các dạng cũ và các dạng đến hạn ôn.
3. Trong mỗi dạng, bé làm 2 câu dễ trước, rồi câu khó xen kẽ với câu dễ.

## Ngoài phạm vi

- Đổi kích thước buổi học (3 bài ôn, 5 bài mới), đổi cách mở khóa tầng, đổi lịch ôn ngắt quãng (PRG-05).
- Bắt buộc làm khởi động, hay nút "chơi lại khởi động" sau khi đã bỏ qua.
- Lưu trạng thái khởi động lên máy chủ: chỉ nằm trong `localStorage` hiện có.

## Quy ước

- "Câu khó" của dạng đang ở tầng T (2 hoặc 3) là câu tầng T; "câu dễ" là câu tầng T − 1. Dạng đang ở tầng 1 chỉ có câu tầng 1 (không có gì dễ hơn) nên giữ nguyên thứ tự và tầng.
- Danh sách ưu tiên `PRIORITY_TEMPLATES` hiện là `sqrt.basic`, `sqrt.calc`, `sqrt.mix`, `expr.xy`, `func.linear` (theo thứ tự đó; hai dạng 中2 thêm 12/2026, xem CHU-05). Phần toán mới thêm sau này đưa vào danh sách này.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MDO-01 | (Sửa 12/2026, LVL-07: level toán lớp 1–6 không có khởi động.) `warmupNeeded(lastDay, today)` là false chỉ khi `lastDay` đúng bằng `today` (cả hai dạng `YYYY-MM-DD`); `lastDay` là null, chuỗi lạ, ngày khác (kể cả ngày sau `today` khi đồng hồ máy lùi) thì true. | unit |
| MDO-02 | Bản ghi tiến độ hiện có `kl_progress_<profileId>` thêm trường `warmup` (ngày giờ Nhật bé đã xong hoặc bỏ qua khởi động); không thêm khóa `localStorage` nào khác. Khi bấm "Skip warm-up" hay xong khởi động thì ghi `warmup` là hôm nay. Mở `/math` lại trong cùng ngày (kể cả tải lại trang) thì vào thẳng 例題 đầu tiên, không hiện khởi động; sang ngày giờ Nhật kế tiếp, hay `warmup` hỏng hoặc không có thì hiện khởi động. Các trường `learned`, `tiers`, `history` được giữ nguyên. | e2e |
| MDO-03 | (Sửa 12/2026, LVL-06: đã đặt level toán hay bé lớp 1–6 thì theo level.) (Sửa 12/2026, MHA-12: thêm `neg.mix`, `sqrt.simplify` ở cuối danh sách.) `planSession`: dạng thuộc `PRIORITY_TEMPLATES` chưa học được chọn làm dạng mới, theo thứ tự danh sách, **trước** các dạng của `LESSON_ORDER` (bé chưa học hết 14 dạng 中1 vẫn gặp 平方根 trước); khi đã học hết `PRIORITY_TEMPLATES` thì dạng mới là dạng đầu tiên chưa học của `LESSON_ORDER` như cũ. | unit |
| MDO-04 | `planSession`: khối dạng mới (例題 và các bài) xếp **trước** các khối ôn (đến hạn); khi chỉ định `focus` thì chỉ có khối của dạng đó. Số bài mỗi khối giữ nguyên (5 bài mới, 3 bài ôn), các dạng đến hạn vẫn tối đa 3 và không trùng dạng mới. | unit |
| MDO-05 | Trong một khối của dạng đang ở tầng T ≥ 2: 例題 dùng tầng T − 1; các bài theo thứ tự dễ, dễ, khó, dễ, khó (khối 5 bài) hay dễ, dễ, khó (khối 3 bài); seed của từng bài vẫn xác định theo seed buổi học. Dạng ở tầng 1: mọi phần tử tầng 1 như trước. Bài chèn lại (`retry`) giữ tầng của bài sai. | unit |
| MDO-06 | (Sửa 12/2026, MHA-02.) Mọi bài của dạng, cả bài dễ ở tầng thấp hơn, đều vào lịch sử đổi tầng (MTH-07) và đánh dấu dạng đã học; `/api/attempts` nhận tầng thật của từng bài. | unit |
| MDO-07 | Trên `/math` (không `?skill=`) với bé đã có tiến độ (đã học đủ 14 dạng 中1 hoặc chưa) và `/api/reviews` trả hai dạng đến hạn: bài đầu tiên sau khởi động là một dạng 平方根 (tiêu đề "Square roots…" hay các dạng 平方根 khác), trước các dạng đến hạn. | e2e |
| MDO-08 | Trên `/math?skill=sqrt.basic&seed=1` với dạng đó đang ở tầng 2: 例題 hiện nhãn tầng 基本; năm bài theo thứ tự nhãn 基本, 基本, 標準, 基本, 標準; kết quả gửi `/api/attempts` có `tier` tương ứng 1, 1, 2, 1, 2. | e2e |

## Bảo mật và dữ liệu cá nhân

Chỉ logic phía trình duyệt và một trường ngày trong bản ghi `localStorage` đã có (không tên bé, không dữ liệu nhạy cảm). Không request, route, migration, cấu hình hay package mới.
Giá trị đọc từ `localStorage` được kiểm kiểu trước khi dùng (MDO-01, MDO-02).
