# Spec: Math Dojo, bài tập căn bậc hai (平方根)

- **Mã tiền tố:** `SQR`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/templates.ts`, `lib/game/plan.ts`, `lib/game/answer.ts`, `components/MathDojo.tsx` (không cần đổi giao diện).
  Dựa trên [math-dojo.md](math-dojo.md) (MTH-01, MTH-07, MTH-12, MTH-17).

## Mục tiêu

Thêm chương 平方根 (căn bậc hai, 中3) vào Math Dojo cho bé đã học hết 14 dạng 中1: ba mẫu đề mới, mỗi mẫu có ba tầng 基本 / 標準 / 応用,
có 例題 giải từng bước và lời giải thích khi sai. Đáp số luôn là số nguyên nhập bằng bàn phím số hiện có.

## Ngoài phạm vi

- Căn không khai được (ví dụ 2√3, √2 + √8) và trục căn thức: cần khung nhập biểu thức mới, để giai đoạn sau.
- Phương trình x² = a, bảng số, ước lượng √2 ≈ 1,41.
- Đổi cấu trúc dữ liệu, bảng Supabase, API hay cookie: kết quả ghi như mọi mẫu Math Dojo (`template` mới là chuỗi hợp lệ theo PRG-02).

## Ba mẫu mới

| Mẫu | Đề | Đáp số |
|---|---|---|
| `sqrt.basic` | dạng 1: `√n²` (ví dụ `√49`); dạng 2: `−√n²`; dạng 3: `(√a)²` | n; −n; a |
| `sqrt.calc` | dạng 1: `√a × √b` với a = m·p², b = m·q² (m không phải số chính phương); dạng 2: `√a ÷ √b` với a = m·p²·q², b = m·q² | m·p·q; p |
| `sqrt.mix` | dạng 1: `√A + √B`; dạng 2: `√A − √B`; dạng 3: `c√A − d√B` (hệ số c, d từ 2), với A = u², B = v² | u + v; u − v; c·u − d·v |

Giới hạn theo tầng 1 / 2 / 3: mọi số dưới dấu căn và số trong đề tối đa **144 / 400 / 900**; hệ số c, d tối đa 5 / 9 / 12; u, v từ 2 và khác nhau.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SQR-01 | (Sửa 12/2026, LVL-05: sau 21 dạng 中学 còn các dạng tiểu học ở cuối `TEMPLATES`.) (Sửa 12/2026, MHA-12: thêm `neg.mix`, `sqrt.simplify` ở cuối danh sách.) (Sửa 12/2026, xem CHU-01: sau ba mẫu này còn thêm `expr.xy`, `func.linear` ở cuối; 14 mẫu cũ và ba mẫu 平方根 giữ nguyên vị trí.) `TEMPLATES` có thêm đúng `sqrt.basic`, `sqrt.calc`, `sqrt.mix` **ở cuối** (14 mẫu cũ giữ nguyên vị trí và thứ tự, nên đề cũ không đổi); `TEMPLATE_INFO` của mỗi mẫu có tên tiếng Anh và thuật ngữ Nhật chứa 平方根. | unit |
| SQR-02 | Cùng mẫu, tầng, seed thì cùng đề. Với 500 seed mỗi mẫu ở mỗi tầng: `kind` là `value`, đáp số là số nguyên, `prompt` chứa `√`, không có `+ −`, `− −` hay `1√`, và có đúng các dạng ở bảng trên (cả ba dạng đều xuất hiện ở `sqrt.basic` mọi tầng; `sqrt.calc` có cả hai dạng; `sqrt.mix` tầng 1 chỉ có dạng 1 và 2, tầng 2, 3 có cả ba dạng). | unit |
| SQR-03 | Mọi số xuất hiện trong đề có giá trị tuyệt đối tối đa 144 / 400 / 900 (tầng 1 / 2 / 3), hệ số c, d trong giới hạn bảng trên; ở `sqrt.calc` hai số dưới dấu căn không phải số chính phương và đáp số tính lại từ `params` khớp `answer`; ở `sqrt.mix` dạng 2 và 3 cho cả đáp số âm với một số seed ở tầng 3. | unit |
| SQR-04 | 例題 của mỗi mẫu và dạng có ít nhất 2 bước, dòng cuối kết thúc bằng `= <đáp số>` (dấu trừ in ấn `−`), các bước nhắc đến phép khai căn hay công thức √a × √b = √(ab); `sqrt.basic` dạng 1 có bước `n × n = n²`. | unit |
| SQR-05 | (Sửa 12/2026, MHA-12: thêm `neg.mix`, `sqrt.simplify` ở cuối danh sách.) (Sửa 12/2026, xem MDO-03: 平方根 nay ưu tiên lên trước cả khi bé chưa học hết 14 dạng 中1; `LESSON_ORDER` vẫn có 17 dạng. Sửa tiếp 12/2026, xem CHU-05: `LESSON_ORDER` nay có 19 dạng, 17 dạng đầu như dưới đây; học hết ba dạng 平方根 thì tới `expr.xy`, `func.linear` rồi mới tới 14 dạng 中1.) `LESSON_ORDER` có 17 dạng: 14 dạng 中1 theo MTH-17 rồi `sqrt.basic`, `sqrt.calc`, `sqrt.mix`; bé đã học hết 14 dạng đầu thì buổi học mới là `sqrt.basic`, học xong thì `sqrt.calc`, rồi `sqrt.mix`. Bé chưa học hết 14 dạng đầu thì chưa gặp dạng căn bậc hai (trừ khi mở thẳng bằng `?skill=`). | unit |
| SQR-06 | Thêm mã lỗi `sqrt_mixup` (thuộc `ERROR_CODES`, có lời giải thích tiếng Anh kèm 平方根 theo MTH-06): `sqrt.basic` trả n² (dạng 1, 2) hoặc −n² (dạng 2); `sqrt.calc` trả a·b (dạng 1) hoặc p² (dạng 2, p ≥ 2); `sqrt.mix` dạng 1 trả A + B, dạng 2 trả A − B; dạng 2 của `sqrt.basic` trả +n khi đúng là −n thì gán `sign`; không khớp thì `other`. Đáp án sai trùng đáp án đúng không bao giờ bị gán mã lỗi. | unit |
| SQR-07 | Trên `/math?skill=sqrt.basic&seed=1`: sau khởi động và 例題, bài hiện đề có `√` (`data-testid="prompt"`), nhập đáp số bằng bàn phím số; nhập n² (kiểu `sqrt_mixup`) thì hiện lời giải thích kèm 平方根; nhập đúng thì báo đúng; kết quả gửi `/api/attempts` có `game` `math`, `template` `sqrt.basic`, `step` null, `error_code` đúng; axe không có lỗi serious/critical; trên điện thoại 360 px không cuộn ngang. Tương tự mở được `sqrt.calc` và `sqrt.mix`. | e2e |
| SQR-08 | Mọi đề `sqrt.*` do `generate` sinh (mọi tầng) cùng đáp án sai kiểu `sqrt_mixup` đều qua bộ kiểm của `POST /api/attempts` (`handleAttempts` trả 200), nên kết quả không bị bỏ khi gửi. | unit |

## Bảo mật và dữ liệu cá nhân

Đề sinh hoàn toàn trên trình duyệt từ code trong repo, không gọi dịch vụ ngoài, không khóa hay biến môi trường mới, không migration.
Kết quả vào cùng `kid_attempts` (`game` `math`); `template` khớp `^[a-z0-9_.]{1,40}$`, `error_code` `sqrt_mixup` khớp `^[a-z_]{1,40}$`.
Không thêm dữ liệu cá nhân.
