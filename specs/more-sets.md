# Spec: Thêm bộ đề mới cho Science và Reading

- **Mã tiền tố:** `SET`
- **Trạng thái:** nháp
- **File liên quan:** `content/science.json`, `content/reading.json`. Dựa trên [science-quiz.md](science-quiz.md) (SCI-01..03), [reading.md](reading.md) (RDG-01..06).

## Mục tiêu

Bé chơi nhiều lần không gặp lại câu cũ quá sớm: Science có thêm câu ở mọi chủ đề và tầng, Reading có thêm đoạn văn ở mọi chủ đề, mức 1 và 2.
Câu mới theo đúng các ràng buộc nội dung sẵn có (SCI-01..03, RDG-01..06); chỉ thêm dữ liệu, không đổi code.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SET-01 | `content/science.json`: mỗi (chủ đề, tầng) 1–3 có ít nhất 15 câu và tầng 4 có ít nhất 18 câu (tổng ít nhất 315); số câu chưa dùng trong một trạm (ngân hàng trừ 10) luôn ≥ 5, đủ cho thẻ Skip (SKP-01). | unit |
| SET-02 | `content/science.json`: trong mỗi (chủ đề, tầng) mọi câu `question` khác nhau (không phân biệt hoa thường) và không lặp lại nội dung câu của tầng khác trong cùng chủ đề; mỗi đáp án đúng trải đều: không vị trí đáp án (0..3) nào chiếm quá 60% số câu của một (chủ đề, tầng). | unit |
| SET-03 | `content/reading.json`: mỗi (chủ đề, mức) 1 và 2 có ít nhất 5 đoạn (tổng mức 1 và 2 ít nhất 50); id và title không trùng, theo RDG-05; đáp án đúng không dồn một vị trí: không vị trí nào chiếm quá 60% số câu của một (chủ đề, mức). | unit |
| SET-05 | Các câu Science gốc (12 câu đầu mỗi tầng 1–3 của mỗi chủ đề) và các đoạn Reading gốc (4 đoạn đầu mỗi mức 1–2) giữ nguyên nội dung và thứ tự; nội dung mới chỉ thêm vào cuối danh sách (EXP-05 và EXP-20 chỉ khóa phần gốc, `q` và `p` là vị trí trong danh sách nên không đổi). Tầng 4 giữ ràng buộc EXP-06, EXP-07 (không trùng câu, độ dài lựa chọn). | unit |
| SET-04 | Chơi Science (mọi chủ đề, tầng) với vài seed vẫn dựng được trạm 10 câu không trùng id, và chọn đoạn Reading vẫn ưu tiên đoạn chưa đọc (RDG-07) trên danh sách mới; các test SCI, RDG và EXP hiện có vẫn đạt. | unit |

## Bảo mật và dữ liệu cá nhân

Chỉ thêm văn bản tĩnh tiếng Anh trong repo, không liên kết, không HTML, không dữ liệu cá nhân (theo SCI-03, RDG-06, SEC-12).
