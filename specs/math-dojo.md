# Spec: Math Dojo, toán 中1 kiểu Nhật

- **Mã tiền tố:** `MTH`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `lib/game/*.ts`, `components/MathDojo.tsx`, `components/Warmup.tsx`, `components/Keypad.tsx`, `app/math/page.tsx`

## Mục tiêu

Rèn tốc độ tính và tư duy qua các dạng toán lớp 7 Nhật (中1): 正負の数 và 一次方程式. Một buổi gồm khởi động 百ます計算,
bài mẫu (例題) rồi bài cùng dạng (類題) làm từng bước, chẩn đoán lỗi và đưa bài luyện lại.

## Ngoài phạm vi

- 文字の式, 比例と反比例 (giai đoạn 2); 中2 (giai đoạn 3); hình học.
- Nhập biểu thức chữ tự do: bước giải nhập theo khung có sẵn (`□x = □`, `x = □`).

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MTH-01 | Có 9 mẫu đề: `neg.add`, `neg.sub`, `neg.mul`, `neg.div`, `neg.order`, `neg.pow`, `eq.basic` (ax + b = c), `eq.both` (ax + b = cx + d), `eq.paren` (a(x + b) = c). Cùng mẫu, tầng và seed thì sinh cùng đề; với 500 seed mỗi mẫu, đáp số là số nguyên, phép chia chia hết, hệ số của x ở phương trình khác 0 và a ≠ c. | unit |
| MTH-02 | Mỗi mẫu có 3 tầng 基本 / 標準 / 応用: số trong đề có giá trị tuyệt đối tối đa 9 / 20 / 50 (lũy thừa: cơ số tối đa 5 / 9 / 12). | unit |
| MTH-03 | Ô trả lời nhận số nguyên có dấu `-` hoặc `−`, có khoảng trắng, và phân số `a/b` (rút gọn, dấu đặt ở tử); chuỗi khác (rỗng, chữ, `1/0`, quá 12 ký tự) trả null. | unit |
| MTH-04 | Phương trình giải 2 bước: bước 1 khung `□x = □` (đúng khi tỉ lệ với dạng chuẩn sau chuyển vế, ví dụ `2x = 12` hay `−2x = −12`; hệ số 0 là sai), bước 2 khung `x = □`. Mỗi bước được chấm riêng. | unit |
| MTH-05 | Khi sai, hệ thống gán mã lỗi: `sign` (cộng trừ số âm sai dấu), `sign_rule` (nhân chia sai dấu), `order_of_ops` (tính từ trái sang phải), `pow_sign` (nhầm (−a)² với −a²), `transpose_sign` (quên đổi dấu số hạng tự do khi chuyển vế), `transpose_sign_x` (quên đổi dấu hạng tử chứa x), `distribute` (chỉ nhân vào số hạng đầu trong ngoặc), `divide_wrong` (nhân thay vì chia ở bước cuối); không khớp thì `other`. | unit |
| MTH-06 | Mỗi mã lỗi có lời giải thích tiếng Anh ngắn và thuật ngữ tiếng Nhật (ví dụ `transpose_sign`: "When a number moves across =, its sign changes." / 移項すると符号が変わる). | unit |
| MTH-07 | Đổi tầng: đúng ít nhất 8 trong 10 bài gần nhất ở tầng hiện tại thì lên tầng (tối đa 3); sai 2 bài liền thì xuống tầng (tối thiểu 1). | unit |
| MTH-08 | Kế hoạch buổi học: dạng đến hạn ôn xếp trước, rồi dạng mới theo thứ tự bài học; mỗi dạng mở đầu bằng 例題 có lời giải từng bước; bài sai thì một 類題 (cùng mẫu, seed khác) được chèn sau 2 bài. | unit |
| MTH-09 | Khởi động 百ます: lưới 10×10, hàng và cột là số từ −9 đến 9 (khác 0) sinh theo seed, phép cộng; chấm từng ô; kết thúc trả thời gian và số ô đúng; kỷ lục tốt nhất lưu trên máy. | unit |
| MTH-10 | Trên trang `/math`: nhập sai bước 1 của phương trình thì hiện lời giải thích lỗi kèm tiếng Nhật; nút Delete nằm trong ô trả lời, nút gửi bước nằm riêng dưới bàn phím; kết quả được gửi tới `/api/attempts` và body không chứa mã hồ sơ. | e2e |
| MTH-11 | Gõ số bằng bàn phím máy tính được (chữ số, `-`, `/`, Backspace, Enter); trang `/` và `/math` không có lỗi trợ năng mức serious/critical theo axe. | e2e |

## Bảo mật và dữ liệu cá nhân

Đề sinh hoàn toàn trên trình duyệt từ code trong repo, không gọi dịch vụ ngoài. Kết quả gửi theo `progress.md`.

## Câu hỏi còn mở

- Đề hiển thị tiếng Anh kèm thuật ngữ Nhật; công tắc chuyển hẳn sang tiếng Nhật làm ở giai đoạn 2.
