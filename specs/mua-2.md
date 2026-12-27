# Mùa 2, đợt 1: bộ đề khó hơn, tự lên xuống tầng, tầng 5

- **Trạng thái:** đã duyệt 12/2026 (chủ dự án duyệt bản đề xuất "mùa 2"); đợt 1 gồm bộ đề khó và tự lên tầng. Đợt 2, 3 (Đua 60 Giây,
  Trùm Tuần, Thám Tử Bột Trắng, sticker mới) không nằm trong spec này.
- **File liên quan:** `lib/game/{tier,levels,templates,answer,plan,science,memory,daily,spelling,skills}.ts`, `lib/server/levels.ts`,
  `app/api/levels/route.ts`, `components/{LevelToast,Science,MathDojo,Daily,SpellingMonsters}.tsx`, `content/{science-5,spelling-2,memory-concepts}.json`,
  `supabase/migrations/0010_tier_five.sql`.

## Hiện trạng trước khi làm

Math Dojo và Memory Match đã tự đổi tầng (chỉ lưu trên máy). Science Quiz thì không: mọi tầng mở sẵn và bé tự chọn, nên bé chơi mãi tầng dễ.

## Tự lên, xuống tầng

"Đúng sạch" là đúng ngay lần đầu và không dùng thẻ Hint hay 50:50.

| Mã | Tiêu chí | Kiểm bằng |
|---|---|---|
| MHA-01 | `nextTier(tier, history, min, max)`: xét 10 kết quả gần nhất (chưa đủ 10 thì giữ nguyên); ít nhất 8 đúng sạch thì lên một tầng (tối đa `max`); dưới 5 đúng (đúng có gợi ý vẫn là đúng) thì xuống một tầng (tối thiểu `min`); còn lại giữ nguyên. Mỗi phần tử của `history` là `true`, `false` hoặc `'hint'`. | unit |
| MHA-02 | Math Dojo: mọi bài của dạng (cả bài dễ) vào lịch sử 10 bài gần nhất qua `recordMark`; đổi tầng thì lịch sử của dạng về rỗng; bản ghi cũ chỉ có `true`/`false` vẫn đọc được. | unit |
| MHA-03 | Dùng thẻ Hint ở một câu của Math Dojo hay Science Quiz thì kết quả của câu đó gửi `hint_used: true` (Science: 50:50 cũng vậy như SCI-12); câu không dùng thì `false`. Trang `/parents` nói rõ có ghi việc dùng gợi ý. | unit, e2e |
| MHA-04 | `scienceLevels(rows)` (hàm thuần; `rows` mới trước cũ sau, chưa tin cậy) trả cho từng chủ đề `{ level, top }`: `top` là tầng cao nhất đã mở = 1 + tầng cao nhất từng có 10 câu liền nhau (cùng chủ đề, cùng tầng) với ít nhất 8 đúng sạch, tối đa 5 với `matter` và 4 với chủ đề khác; `level` bằng `top`, giảm 1 (tối thiểu 1) khi 10 câu gần nhất ở tầng `top` có dưới 5 câu đúng. Dòng hỏng, tầng ngoài 1–5, chủ đề lạ bị bỏ qua. | unit |
| MHA-05 | `GET /api/levels`: chưa đăng nhập 401, thiếu cấu hình 503, Supabase lỗi 502; đã đăng nhập thì đọc `kid_attempts` của đúng bé trong cookie (chỉ cột `skill,tier,correct,hint_used`, `game=eq.science`, mới nhất trước, tối đa 1000 dòng) và trả `{ science: { <topic>: { level, top } } }`. Mã hồ sơ trong query bị bỏ qua. Không ghi gì. | unit |
| MHA-06 | Màn chọn của Science Quiz đánh dấu tầng `level` của từng chủ đề bằng chữ "Your level" (không chỉ bằng màu). API lỗi thì không đánh dấu, vẫn chơi được mọi tầng 1–4. | e2e |
| MHA-07 | Sảnh hiện thông báo tiếng Việt "Mở khóa tầng N: <chủ đề>" cho tầng mới mở mà máy này chưa báo (tối đa 3 thông báo, tầng cao trước), là liên kết vào đúng tầng, có nút đóng; đã đóng hay đã bấm thì không hiện lại (khóa `kl_levels_<mã hồ sơ>`, chỉ gồm mã chủ đề và số tầng). Dạng toán: lần đầu mở sảnh chỉ ghi nhớ tầng hiện có, sau đó tầng tăng mới báo. | unit, e2e |

## Tầng 5 "Chuyên gia"

| Mã | Tiêu chí | Kiểm bằng |
|---|---|---|
| MHA-08 | Chỉ `matter` có tầng 5 (`content/science-5.json`, ít nhất 15 câu, `id` bắt đầu `e_`, đúng ràng buộc của SCI-01 đến SCI-03, câu không trùng các tầng khác, đáp án trải đều các vị trí). `buildStation('matter', 5, seed)` trả 10 câu; chủ đề khác ở tầng 5 ném lỗi. | unit |
| MHA-09 | Nút "Master" (達人・上級) của Vật chất chỉ hiện khi `top` là 5 hoặc bé đã có sao tầng 5; `/science?topic=matter&tier=5` khi chưa mở thì về màn chọn. | e2e |
| MHA-10 | Sao tầng 5 lưu ở phần tử thứ năm của `stars`; bản ghi 3 hay 4 sao đọc như trước (EXP-09), chưa chơi tầng 5 thì bản ghi vẫn 4 sao. | unit |
| MHA-11 | (Sửa 12/2026, LVL-01: thêm migration 0019.) (Sửa 12/2026, AUD-05: thêm migration 0018.) (Sửa 12/2026, ICO-13: thêm migration 0016.) (Sửa 12/2026, GGL-24: thêm migration 0015.) (Sửa 12/2026, MAP-11: thêm migration 0013.) (Sửa 12/2026, BTL-28: thêm migration 0012.) (Sửa 12/2026, SAV-01: sau 0010 có 0011.) `POST /api/attempts` nhận `tier` 1–5 (6 trở lên bị 400); migration `0010_tier_five.sql` nới `kid_attempts_tier_check` thành 1–5, không đụng gì khác; bảng kỹ năng ở `/admin` tính và hiện được "Tầng 5 (Chuyên gia)". | unit |

## Toán: số âm và căn bậc hai tầng 2–4

| Mã | Tiêu chí | Kiểm bằng |
|---|---|---|
| MHA-12 | (Sửa 12/2026, LVL-05: sau 21 dạng 中学 còn các dạng tiểu học ở cuối `TEMPLATES`.) Hai mẫu mới ở cuối `TEMPLATES`, `LESSON_ORDER`, `PRIORITY_TEMPLATES`: `neg.mix`, `sqrt.simplify`, chỉ có tầng 2–4 (`tierRange`); mẫu cũ vẫn 1–3 và đề không đổi. `planSession` kẹp tầng vào khoảng của mẫu; tầng dễ của khối không thấp hơn tầng nhỏ nhất của mẫu. | unit |
| MHA-13 | `neg.mix`: tầng 2 bốn số nguyên hoặc ba số thập phân; tầng 3 phân số, nhân chia nối tiếp, lũy thừa hai và ba; tầng 4 bài nhiệt độ và trung bình các độ lệch. Các đề mẫu của bản duyệt cho đúng đáp số: 1; −1,5; 1/12; 12; 0; −17; −2; 71. | unit |
| MHA-14 | `sqrt.simplify`: tầng 2 cộng, trừ căn đồng dạng; tầng 3 nhân phân phối và trục căn thức; tầng 4 hiệu hai bình phương, bình phương của tổng (hiệu) và số nguyên lớn nhất nhỏ hơn √a. Các đề mẫu cho đúng: 5√3; 3√2; 2√3 − 2; 2√3; 1; 4 + 2√3; 7. | unit |
| MHA-15 | Mỗi (mẫu mới, tầng) sinh ít nhất 30 đề khác nhau; cùng seed cùng đề; `params` tối đa 8 khóa số nguyên trong ±10000; bước cuối của lời giải là đáp số; đáp số kiểm lại bằng phép tính số thực khớp. | unit |
| MHA-16 | Đáp số thập phân, phân số chấm chính xác: `-1.5`, `-3/2`, `−15/10` đều đúng cho −1,5. Phím "." chỉ hiện (và chỉ nhận từ bàn phím máy tính) ở bài `neg.mix`; mẫu khác vẫn không nhận dấu chấm. | unit, e2e |
| MHA-17 | Đáp số dạng căn nhập vào khung □√□ (có thêm + □ khi có số hạng tự do). Bằng giá trị nhưng chưa rút gọn (√12 thay vì 2√3) thì sai với mã `not_simplified` và lời nhắc riêng. Ô hệ số để trống được hiểu là 1 (√2 = 1√2) và màn hình có nhắc. | unit, e2e |

## Bộ đề khác

| Mã | Tiêu chí | Kiểm bằng |
|---|---|---|
| MHA-18 | Sự sống tầng 3 và 4 mỗi tầng có thêm 10 câu (tổng 20 câu mới) ở cuối danh sách, câu cũ giữ nguyên vị trí. Có câu về kính hiển vi, bào tử, lá bọc giấy bạc với iốt, cồn ấm, BTB. | unit |
| MHA-19 | Ghép cặp động vật dùng 3 bộ khái niệm, mỗi bộ 8 cặp (`content/memory-concepts.json`): tầng 1 lớp động vật, tầng 2 nhóm dễ nhầm, tầng 3 vai trò và thích nghi (thẻ chữ là câu đố). Trong một bộ, khái niệm và câu đố không trùng nhau. Tên trợ năng của thẻ hình là tên con vật, không lộ khái niệm. Chủ đề khác giữ nguyên (hành tinh tầng 1 vẫn 6 cặp). Trong một bộ, mỗi thẻ chữ chỉ hợp với một con vật. | unit, e2e |
| MHA-20 | `buildBoss(date)` trả một câu khoa học tầng 3 (cao hơn câu trong ngày một tầng), cùng ngày thì mọi bé cùng câu, khác chủ đề với hai câu khoa học trong ngày; ngày sai thì ném lỗi. Kết quả gửi riêng: `daily`, `daily.science`, tier 3, `params.n` 6. | unit |
| MHA-21 | Làm xong 5 câu Daily, bé nhận 5 xu mỗi câu đúng (vào ví xu của Quái Vật Tiếng Việt). Màn kết quả mời "Câu Trùm" một lần: đúng thì nhận thêm đúng số xu đó (xu nhân đôi), sai thì không mất gì. Mở lại trang thì không cộng lần nữa và không mời lại. Xu được ghi ngay vào ví chờ `kl_coins_<mã hồ sơ>` (chỉ một số nguyên) lúc xong câu, rồi mới gộp với máy chủ và chuyển vào ví; đóng trang sớm, mạng lỗi hay máy chủ có nhiều xu hơn đều không mất xu, lần mở Daily hoặc Quái Vật sau sẽ cộng nốt đúng một lần. Giới hạn: hai máy (hay hai tab) cùng kiếm xu một lúc thì khi gộp máy chủ lấy số lớn hơn (QVT-25). Trình duyệt đã đổi sang bé khác thì không đọc, không ghi tiến độ của bé kia. Trả lời xong thì trang cuộn tới lời giải. | unit, e2e |

## Chính tả mùa 2: Lâu Đài Hỏi Ngã

| Mã | Tiêu chí | Kiểm bằng |
|---|---|---|
| MHA-22 | `content/spelling-2.json`: 10 quái vật (chương 11–20), ít nhất 12 câu mỗi quái, ít nhất 40 từ khác nhau, đủ ba dạng `pick`, `find` (tìm lỗi trong câu), `fill` (điền âm, vần); đúng các ràng buộc của QVT-02, QVT-03; mã câu không trùng mùa 1. | unit |
| MHA-23 | Câu `fill`: `text` có đúng một dấu `_`; chữ chứa `_` điền `answer` vào thì ra `full`; `options` 2–3 lựa chọn. Trả lời xong hiện cả chữ `full`. | unit, e2e |
| MHA-24 | Bản đồ và Sổ Bí Kíp chia hai phần, mỗi phần đếm riêng `/10`. Chương 11 mở ngay từ đầu; các chương sau của mùa 2 mở lần lượt. Mỗi quái có hình riêng. | unit, e2e |
| MHA-25 | Mùa 1 giữ nguyên: Phù Thủy Lẫn Lộn chỉ hỏi câu của mùa 1; tiến độ cũ đọc và gộp như trước. | unit |

## Bảo mật và dữ liệu

- `/api/levels` chỉ đọc, chỉ trả số tầng, lấy mã hồ sơ từ cookie đã ký. Không cột mới, không loại dữ liệu mới của trẻ.
- `kl_levels_<mã hồ sơ>` chỉ có mã chủ đề và số tầng. Không biến môi trường mới, không gọi dịch vụ ngoài.
- Xu tính trên trình duyệt như Quái Vật Tiếng Việt đang làm: bé có thể tự sửa, chấp nhận vì chỉ là điểm chơi trong nhà.

## Ngoài phạm vi

- Logic Lab, Code Quest, STEM Reading chưa tự lên tầng. Tầng toán vẫn lưu trên máy.
- Câu khoa học vẫn bằng tiếng Anh kèm thuật ngữ Nhật như cả ngân hàng hiện có.
