# Spec: Math Dojo, hai dạng 中2 đầu tiên: 式の値 (hai chữ) và 一次関数

- **Mã tiền tố:** `CHU`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/templates.ts`, `lib/game/answer.ts`, `lib/game/plan.ts` (không cần đổi giao diện `components/MathDojo.tsx`).
  Dựa trên [math-dojo.md](math-dojo.md) (MTH-02, MTH-06, MTH-12, MTH-13), [sqrt.md](sqrt.md) (SQR-01, SQR-05) và [math-order.md](math-order.md) (MDO-03).

## Mục tiêu (Le Thuy yêu cầu 14/12/2026: "Thêm dạng bài mới cho Math Dojo")

Bé đã có 14 dạng 中1 và 3 dạng 平方根. Thêm hai dạng đầu tiên của 中2, cùng phong cách: ba tầng 基本 / 標準 / 応用,
có 例題 giải từng bước, chẩn đoán lỗi khi sai, đáp số luôn là **một số nguyên** nhập bằng bàn phím số hiện có
(nên không cần khung nhập mới).

## Ngoài phạm vi

- 連立方程式 (cần khung nhập hai ô x = □, y = □), 単項式の乗除 (đáp số chứa chữ), đồ thị và vẽ đường thẳng: giai đoạn sau.
- Đổi cấu trúc dữ liệu, bảng Supabase, API hay cookie: kết quả ghi như mọi mẫu Math Dojo (`template` mới khớp PRG-02,
  `params` chỉ có khóa chữ thường và số nguyên).

## Hai mẫu mới

| Mẫu | Dạng | Đề (ví dụ) | Đáp số |
|---|---|---|---|
| `expr.xy` (式の値, 2つの文字) | 1: `ax + by` | When x = 3, y = −2, find the value of 4x − 5y | a·x + b·y |
| | 2: `axy` | When x = −3, y = 4, find the value of 2xy | a·x·y |
| | 3: `ax²y` | When x = −2, y = 3, find the value of −x²y | a·x²·y |
| `func.linear` (一次関数) | 1: giá trị | y = 2x − 3. Find y when x = −4. | a·n + b |
| | 2: 変化の割合 | A linear function passes through (1, 5) and (3, 11). Find the rate of change. | a |
| | 3: 切片 | The line y = ax + b passes through (1, 5) and (3, 11). Find b. | b |

Theo tầng 1 / 2 / 3: `expr.xy` có dạng {1} / {1, 2} / {1, 2, 3}; `func.linear` có dạng {1, 2} / {1, 2, 3} / {1, 2, 3}.
Giới hạn số như MTH-02, MTH-13: mọi số trong đề có giá trị tuyệt đối tối đa 9 / 20 / 50; hệ số a, b của `expr.xy`
và độ dốc a của `func.linear` tối đa 5 / 9 / 12; ở `expr.xy` dạng 3 thì |x| ≤ 5.
`expr.xy` luôn có ít nhất một trong x, y âm (để luyện 負の数を代入するときはかっこをつける).

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CHU-01 | (Sửa 12/2026, LVL-05: sau 21 dạng 中学 còn các dạng tiểu học ở cuối `TEMPLATES`.) (Sửa 12/2026, MHA-12: thêm `neg.mix`, `sqrt.simplify` ở cuối danh sách.) `TEMPLATES` có thêm đúng `expr.xy` rồi `func.linear` **ở cuối**, sau 17 mẫu đã có (17 mẫu cũ giữ nguyên vị trí và thứ tự, nên đề cũ không đổi); `TEMPLATE_INFO` có tên tiếng Anh và thuật ngữ Nhật: `expr.xy` chứa 式の値, `func.linear` chứa 一次関数. | unit |
| CHU-02 | Cùng mẫu, tầng, seed thì cùng đề. Với 500 seed mỗi mẫu ở mỗi tầng: `kind` là `value`, đáp số là số nguyên, đề không có `+ −`, `− −`, `1x`, `1xy`; xuất hiện đúng các dạng theo tầng ở trên (mỗi dạng được phép đều có xuất hiện, dạng không được phép thì không). | unit |
| CHU-03 | Mọi số trong đề có giá trị tuyệt đối tối đa 9 / 20 / 50; hệ số, độ dốc trong giới hạn; x, y, a, b, n khác 0; ở `expr.xy` có ít nhất một số âm trong x, y; ở `func.linear` dạng 2, 3 hai điểm có hoành độ khác nhau (p < q), nằm trên đường y = ax + b, và đáp số tính lại từ `params` khớp `answer`. | unit |
| CHU-04 | 例題 của mỗi mẫu và dạng có ít nhất 2 bước, dòng cuối kết thúc bằng `= <đáp số>` (dấu trừ in ấn `−`); số âm thay vào x, y luôn đặt trong ngoặc (ví dụ `× (−2)`); `func.linear` dạng 2 có bước `÷` giữa hai hiệu, dạng 3 tìm a trước rồi b. | unit |
| CHU-05 | (Sửa 12/2026, MHA-12: thêm `neg.mix`, `sqrt.simplify` ở cuối danh sách.) Thứ tự học: `LESSON_ORDER` có 19 dạng (17 dạng cũ rồi `expr.xy`, `func.linear`); `PRIORITY_TEMPLATES` là `sqrt.basic`, `sqrt.calc`, `sqrt.mix`, `expr.xy`, `func.linear`, nên bé học xong ba dạng 平方根 thì buổi mới là `expr.xy`, rồi `func.linear`, rồi mới tới các dạng 中1 theo MTH-17. Mở thẳng `/math?skill=expr.xy` hay `?skill=func.linear` được. | unit |
| CHU-06 | Thêm mã lỗi `rate_mixup` (thuộc `ERROR_CODES`, lời giải thích tiếng Anh kèm 変化の割合 theo MTH-06). Gán mã khi sai: `expr.xy` trả giá trị tính với \|x\|, \|y\| (quên ngoặc khi thay số âm) → `subst_sign`; `expr.xy` dạng 3 với x < 0 trả −a·x²·y → `pow_sign`; `func.linear` dạng 1 với n < 0 trả a·\|n\| + b → `subst_sign`; dạng 2 trả −a hoặc (q − p) ÷ (y₂ − y₁) (lấy x chia y, nhập dạng số nguyên hay phân số) → `rate_mixup`; dạng 3 trả y₁ + a·p → `transpose_sign`; không khớp thì `other`. Đáp án sai trùng đáp án đúng không bao giờ bị gán mã lỗi. | unit |
| CHU-07 | Mọi đề `expr.xy`, `func.linear` do `generate` sinh (mọi tầng) cùng đáp án sai có mã lỗi đều qua bộ kiểm của `POST /api/attempts` (`handleAttempts` trả 200). | unit |
| CHU-08 | Trên `/math?skill=expr.xy&seed=1`: sau khởi động và 例題, đề hỏi giá trị khi x, y cho trước (`data-testid="prompt"`); nhập giá trị tính với \|x\|, \|y\| thì hiện lời giải thích kèm 負の数を代入するときはかっこをつける, kết quả gửi `/api/attempts` có `game` `math`, `template` `expr.xy`, `step` null, `error_code` `subst_sign`; axe không có lỗi serious/critical. Trên `/math?skill=func.linear&seed=1` ở điện thoại 360 px: không cuộn ngang, nhập đúng thì báo đúng. | e2e |

## Bảo mật và dữ liệu cá nhân

Đề sinh hoàn toàn trên trình duyệt từ code trong repo, không gọi dịch vụ ngoài, không khóa hay biến môi trường mới,
không migration, không package mới. Kết quả vào cùng `kid_attempts` (`game` `math`); `template` khớp `^[a-z0-9_.]{1,40}$`,
`error_code` `rate_mixup` khớp `^[a-z_]{1,40}$`, `params` chỉ có khóa chữ thường (`a`, `b`, `x`, `y`, `n`, `p`, `q`, `form`)
và số nguyên nhỏ. Không thêm dữ liệu cá nhân.
