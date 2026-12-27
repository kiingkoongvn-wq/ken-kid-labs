# Spec: Math Dojo, toán 中1 kiểu Nhật

- **Mã tiền tố:** `MTH`
- **Trạng thái:** đã duyệt (giai đoạn 1); MTH-01 sửa và MTH-12..19 thêm ở giai đoạn 2 (nháp)
- **File liên quan:** `lib/game/*.ts`, `components/MathDojo.tsx`, `components/Warmup.tsx`, `components/Keypad.tsx`, `app/math/page.tsx`

## Mục tiêu

Rèn tốc độ tính và tư duy qua các dạng toán lớp 7 Nhật (中1): 正負の数, 文字の式, 一次方程式 và 比例と反比例
(hai đơn vị giữa thêm ở giai đoạn 2). Một buổi gồm khởi động 百ます計算,
bài mẫu (例題) rồi bài cùng dạng (類題) làm từng bước, chẩn đoán lỗi và đưa bài luyện lại.

## Ngoài phạm vi

- 中2 (giai đoạn 3; hai dạng đầu `expr.xy`, `func.linear` đã thêm 12/2026, xem [math-chu2.md](math-chu2.md)); hình học; đồ thị và tọa độ của 比例と反比例.
- Nhập biểu thức chữ tự do: bước giải nhập theo khung có sẵn (`□x = □`, `x = □`, `□x + □`).
- 文字の式 có nhiều chữ (x và y), phân số trong hệ số, phép chia biểu thức chữ.
- 比例と反比例 có đáp số không nguyên hoặc hệ số tỉ lệ không nguyên.
- Công tắc chuyển hẳn giao diện sang tiếng Nhật (giai đoạn 3).

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MTH-01 | (Sửa 12/2026, MHA-12: thêm hai mẫu, đáp số có thể là số thập phân, phân số, căn.) (Sửa 12/2026, xem SQR-01: 3 mẫu 平方根 thêm ở cuối; xem CHU-01: thêm 2 mẫu 中2 `expr.xy`, `func.linear` ở cuối.) Có 9 mẫu đề của giai đoạn 1 (sửa ở giai đoạn 2: trước là "Có 9 mẫu đề", nay tổng cộng 14 mẫu, 5 mẫu mới ở MTH-12): `neg.add`, `neg.sub`, `neg.mul`, `neg.div`, `neg.order`, `neg.pow`, `eq.basic` (ax + b = c), `eq.both` (ax + b = cx + d), `eq.paren` (a(x + b) = c). Cùng mẫu, tầng và seed thì sinh cùng đề; với 500 seed mỗi mẫu, đáp số là số nguyên, phép chia chia hết, hệ số của x ở phương trình khác 0 và a ≠ c. | unit |
| MTH-02 | Mỗi mẫu có 3 tầng 基本 / 標準 / 応用: số trong đề có giá trị tuyệt đối tối đa 9 / 20 / 50 (lũy thừa: cơ số tối đa 5 / 9 / 12). | unit |
| MTH-03 | Ô trả lời nhận số nguyên có dấu `-` hoặc `−`, có khoảng trắng, và phân số `a/b` (rút gọn, dấu đặt ở tử); chuỗi khác (rỗng, chữ, `1/0`, quá 12 ký tự) trả null. | unit |
| MTH-04 | Phương trình giải 2 bước: bước 1 khung `□x = □` (đúng khi tỉ lệ với dạng chuẩn sau chuyển vế, ví dụ `2x = 12` hay `−2x = −12`; hệ số 0 là sai), bước 2 khung `x = □`. Mỗi bước được chấm riêng. | unit |
| MTH-05 | Khi sai, hệ thống gán mã lỗi: `sign` (cộng trừ số âm sai dấu), `sign_rule` (nhân chia sai dấu), `order_of_ops` (tính từ trái sang phải), `pow_sign` (nhầm (−a)² với −a²), `transpose_sign` (quên đổi dấu số hạng tự do khi chuyển vế), `transpose_sign_x` (quên đổi dấu hạng tử chứa x), `distribute` (chỉ nhân vào số hạng đầu trong ngoặc), `divide_wrong` (nhân thay vì chia ở bước cuối); không khớp thì `other`. | unit |
| MTH-06 | Mỗi mã lỗi có lời giải thích tiếng Anh ngắn và thuật ngữ tiếng Nhật (ví dụ `transpose_sign`: "When a number moves across =, its sign changes." / 移項すると符号が変わる). | unit |
| MTH-07 | Đổi tầng: đúng ít nhất 8 trong 10 bài gần nhất của dạng (cả bài dễ, MHA-02) thì lên tầng (tối đa 3, riêng `neg.mix` và `sqrt.simplify` tối đa 4); (sửa 12/2026, MHA-01) dưới 5 trong 10 bài gần nhất thì xuống tầng (tối thiểu 1), thay cho luật "sai 2 bài liền". | unit |
| MTH-08 | (Sửa 12/2026, xem MDO-03, MDO-04: dạng mới xếp trước dạng ôn, và ba dạng 平方根 ưu tiên lên trước; đã học hết 平方根 thì thứ tự như dưới đây.) Kế hoạch buổi học: dạng đến hạn ôn xếp trước, rồi dạng mới theo thứ tự bài học; mỗi dạng mở đầu bằng 例題 có lời giải từng bước; bài sai thì một 類題 (cùng mẫu, seed khác) được chèn sau 2 bài. | unit |
| MTH-09 | (Sửa 12/2026, SAV-18: kỷ lục theo từng bé.) Khởi động 百ます: lưới 10×10, hàng và cột là số từ −9 đến 9 (khác 0) sinh theo seed, phép cộng; chấm từng ô; kết thúc trả thời gian và số ô đúng; kỷ lục tốt nhất lưu trên máy. | unit |
| MTH-10 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) Trên trang `/math`: nhập sai bước 1 của phương trình thì hiện lời giải thích lỗi kèm tiếng Nhật; nút Delete nằm trong ô trả lời, nút gửi bước nằm riêng dưới bàn phím; kết quả được gửi tới `/api/attempts` và body không chứa mã hồ sơ. | e2e |
| MTH-11 | Gõ số bằng bàn phím máy tính được (chữ số, `-`, `/`, Backspace, Enter); trang `/` và `/math` không có lỗi trợ năng mức serious/critical theo axe. | e2e |

### Giai đoạn 2: 文字の式 và 比例と反比例

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MTH-12 | (Sửa 12/2026, LVL-05: sau 21 dạng 中学 còn các dạng tiểu học ở cuối `TEMPLATES`.) (Sửa 12/2026, xem SQR-01: tổng mẫu nay là 17 vì có thêm 3 mẫu 平方根; xem CHU-01: nay là 19 với 2 mẫu 中2.) Có thêm 5 mẫu đề: `expr.simplify` (rút gọn ax + b + cx + d, các dấu có thể là trừ; a, b, c, d khác 0 và a + c ≠ 0), `expr.distribute` (a(bx + c) với a ∉ {0, 1}, b ≠ 0, c ≠ 0), `expr.subst` (giá trị của biểu thức khi x = n, n ≠ 0), `prop.direct` (比例 y = ax, a nguyên khác 0: cho y = p khi x = q, hỏi y khi x = r), `prop.inverse` (反比例 y = a/x, a nguyên khác 0: cho y = p khi x = q, hỏi y khi x = r, q và r chia hết a). Cùng mẫu, tầng và seed thì sinh cùng đề; với 500 seed mỗi mẫu ở mỗi tầng: đáp số nguyên (với `expr.*` rút gọn: hệ số và hằng số nguyên, hệ số ≠ 0), q, r khác 0 và r ≠ q, `expr.subst` có cả n âm và n dương. Đề hiển thị không có `+ −`, `− −` hay `1x`. | unit |
| MTH-13 | Giới hạn tầng của MTH-02 áp cho mọi số xuất hiện trong đề của 5 mẫu mới (hệ số, hằng số, n, p, q, r): giá trị tuyệt đối tối đa 9 / 20 / 50. `expr.subst` tầng 1, 2 có dạng ax + b; tầng 3 có dạng ax² + b (khi đó \|n\| ≤ 12) hoặc a − bx. | unit |
| MTH-14 | Kiểu trả lời mới `linear`: hai ô theo khung `□x + □` (hệ số, hằng số), mỗi ô chỉ nhận số nguyên (dấu như MTH-03, không nhận phân số); đúng khi cả hai ô bằng đáp số (hằng số 0 phải nhập `0`), sai một ô là sai cả bài; còn ô trống thì không gửi được. `expr.simplify` và `expr.distribute` dùng `linear`; `expr.subst`, `prop.direct`, `prop.inverse` dùng ô một số như `neg.*`. Kết quả `linear` ghi `step` null và `answer` dạng `<ô 1>x+<ô 2>`. | unit |
| MTH-15 | Khi sai ở mẫu mới thì gán mã lỗi: `combine_like` (`expr.simplify`: trả (a + c + b, d), (a + c + d, b), (a + c + b + d, 0), (a, b + c + d) hoặc (c, a + b + d), tức là gộp hằng số với hạng tử chứa x); `distribute` (`expr.distribute`: trả (ab, c)); `subst_sign` (`expr.subst` với n < 0: trả giá trị tính với \|n\|, hoặc với ax² + b trả −a·n² + b); `prop_mixup` (`prop.direct` trả p·q/r, `prop.inverse` trả p·r/q, tức là dùng nhầm quan hệ kia); không khớp thì `other`. Đáp án sai trùng với đáp án đúng không bao giờ bị gán mã lỗi. | unit |
| MTH-16 | Mã lỗi mới có lời giải thích tiếng Anh và thuật ngữ Nhật theo MTH-06: `combine_like` kèm 同類項をまとめる, `subst_sign` kèm 負の数を代入するときはかっこをつける, `prop_mixup` kèm 比例と反比例を区別する; `distribute` giữ lời giải thích hiện có. | unit |
| MTH-17 | (Sửa 12/2026, MHA-12: thêm `neg.mix`, `sqrt.simplify` ở cuối.) (Sửa 12/2026, xem SQR-05: thêm 3 dạng 平方根 ở cuối, 14 dạng này giữ nguyên.) Thứ tự bài học theo sách giáo khoa 中1: `neg.add`, `neg.sub`, `neg.mul`, `neg.div`, `neg.order`, `neg.pow`, `expr.simplify`, `expr.distribute`, `expr.subst`, `eq.basic`, `eq.both`, `eq.paren`, `prop.direct`, `prop.inverse` (正負の数 → 文字の式 → 一次方程式 → 比例と反比例). Dạng mới chỉ được đưa vào sau khi các dạng đứng trước đã học (MTH-08). | unit |
| MTH-18 | Mỗi mẫu mới có 例題 với ít nhất 2 bước và dòng cuối là đáp số đúng: `expr.simplify` gom 同類項 rồi ra `□x + □`; `expr.distribute` nhân từng hạng tử; `expr.subst` thay x bằng `(n)` có ngoặc khi n âm; `prop.direct` tìm a = p ÷ q rồi y = a × r; `prop.inverse` tìm a = p × q rồi y = a ÷ r. | unit |
| MTH-19 | Trên `/math?skill=expr.simplify` (có seed cố định): bài hiện khung hai ô `□x + □`; nhập một đáp án kiểu `combine_like` thì hiện lời giải thích kèm 同類項をまとめる; kết quả gửi tới `/api/attempts` có `template` `expr.simplify`, `step` null; trang không có lỗi trợ năng mức serious/critical theo axe khi đang ở khung hai ô. | e2e |

## Bảo mật và dữ liệu cá nhân

Đề sinh hoàn toàn trên trình duyệt từ code trong repo, không gọi dịch vụ ngoài. Kết quả gửi theo `progress.md`.

Giai đoạn 2 không thêm khóa, biến môi trường, dịch vụ ngoài hay dữ liệu cá nhân: mẫu mới ghi vào cùng `kid_attempts`
với `game` `math`, `answer` là chuỗi bé nhập qua bàn phím số (tối đa 40 ký tự, PRG-02), `params` chỉ là số nguyên của đề.

## Câu hỏi còn mở

- Đề hiển thị tiếng Anh kèm thuật ngữ Nhật; công tắc chuyển hẳn sang tiếng Nhật dời sang giai đoạn 3.
- Đã quyết: khung `linear` chỉ nhận số nguyên (`6/2` là sai), xem MTH-14.
- Đã quyết: `expr.simplify` nhập sai dấu khi có phép trừ được gán `other`, không thêm mã mới.
- Đã quyết: khi hệ số là ±1, đề và 例題 viết `x`/`−x`, bé nhập `1`/`−1` vào ô hệ số.
- Quy ước cho test: đề của bài đang làm có `data-testid="prompt"`; hai ô `linear` tên "Coefficient of x" và "Constant term".
