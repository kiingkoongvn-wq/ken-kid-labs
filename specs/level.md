# Spec: Lớp và level riêng từng trò

- **Mã tiền tố:** `LVL`
- **Trạng thái:** đã duyệt (yêu cầu của chủ dự án 26/12/2026)
- **File liên quan:** `lib/game/kid-levels.ts`, `lib/game/elementary.ts`, `lib/game/templates.ts`, `lib/game/plan.ts`,
  `lib/server/admin.ts`, `lib/server/family-page.ts`, `lib/server/profiles.ts`, `components/MathDojo.tsx`,
  `supabase/migrations/0019_kid_levels.sql`

## Mục tiêu

Bố mẹ chọn lớp cho con (lớp 1–9) và chọn level riêng cho từng trò, không phụ thuộc lớp: bé lớp 3 vẫn có thể học toán lớp 6.
Mỗi môn có cách gọi level riêng: Toán theo lớp, Khoa học theo Easy–Expert, STEM Reading theo B1–B3… Math Dojo có thêm bài lớp 1 đến lớp 6.

## Ngoài phạm vi

- Daily Challenge: đề giống nhau cho mọi bé trong ngày (DLY-01), nên không có level.
- Quái Vật Tiếng Việt: đi theo bản đồ 10 trang mỗi mùa, chưa chia level.
- Khoa học, STEM Reading cho lớp 1–6 (kho hiện ở mức 中学; câu Khoa học 小4–小6 chỉ có trong Brain Battle).
- Không khóa các tầng khác: bé vẫn tự chọn tầng khác được (OPN-01).

## Level của từng trò

| Trò | Level bố mẹ chọn | Tự động (không chọn) |
|---|---|---|
| Math Dojo | Lớp 1–9 (小1–小6, 中1–中3) | Lớp 1–6: theo lớp của bé. Lớp 7–9: chương trình 中学 như trước |
| Brain Battle (bản đồ) | Vùng lớp 4–8 (小4–中2) | Theo lớp của bé |
| Science Quiz | Easy, Medium, Hard, Expert | Tự lên xuống theo kết quả từng chủ đề (MHA-05) |
| STEM Reading | B1, B2, B3 | Không gợi ý |
| Logic Lab | Tầng 1–4 | Không gợi ý |
| Code Quest | Basic, Loop, Condition, Expert | Không gợi ý |
| Memory Match | Tầng 1–3 | Tự lên xuống theo số sao (MEM-09) |

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| LVL-01 | Migration `0019_kid_levels.sql` nới `kid_profiles.grade` thành 1–9 và thêm cột `levels` (jsonb, object, mặc định `{}`, tối đa 300 ký tự). Không xóa hay sửa dữ liệu cũ, không đổi quyền hay RLS; bản web đang chạy vẫn dùng được. | unit |
| LVL-02 | Khi tạo hồ sơ ở `/bo-me` hay `/admin` thì chọn được lớp 1–9 (không chọn sẵn lớp nào) và level của từng trò trong bảng trên; để "Tự động" thì trò đó không được ghi. Lớp và level độc lập (lớp 3, toán lớp 6 ghi được). Lớp ngoài 1–9, level không có trong bảng thì 400 và không ghi gì. | unit |
| LVL-03 | Khi sửa hồ sơ đã có ở `/bo-me` hay `/admin` thì đổi được tên, lớp và level; form hiện đúng giá trị đang lưu; chọn lại "Tự động" thì bỏ level của trò đó. Form gửi thiếu hẳn phần level (trang cũ còn mở) thì level đang có được giữ nguyên. Thẻ của bé hiện các level đã đặt. | unit |
| LVL-04 | `GET /api/me` có thêm `levels` khi bố mẹ đã đặt level (chỉ trò và level hợp lệ; dữ liệu lạ trong cơ sở dữ liệu bị bỏ); chưa đặt thì phản hồi như cũ. `GET /api/profiles` không trả level. | unit |
| LVL-05 | Math Dojo có dạng bài cho cả 6 lớp tiểu học, mỗi lớp ít nhất 5 dạng, mỗi dạng ba tầng: đề tiếng Anh kèm thuật ngữ Nhật, 4 lựa chọn khác giá trị, đúng một đáp án (test tính lại từ chữ trên đề), không số âm, không đoán được nhờ là số lớn nhất hay nhỏ nhất. 小4–小6 dùng chung dạng của Brain Battle (MAP-08). Dạng mới nằm cuối `TEMPLATES`; đề của 21 dạng cũ không đổi. 時間 của 小2 chỉ đổi 1–2 giờ và giải bằng cộng, trừ (nhân số tròn chục là bài 小3). | unit |
| LVL-06 | Buổi học Math Dojo theo level toán: lớp 1–6 chỉ có dạng của đúng lớp đó; lớp 7, 8, 9 học dạng mới của lớp mình trước rồi tới lớp dưới trong 中学. Bài ôn đến hạn của lớp cao hơn level thì không hiện. Bé lớp 7–9 chưa đặt level thì buổi học giống hệt trước (MDO-03, MDO-04). Buổi học tiểu học không hỏi lại y nguyên câu đã có trong buổi, kể cả 例題, bài làm lại và bài thay khi Skip. Sảnh chỉ đếm bài ôn của lớp mà level cho hiện (mỗi buổi vẫn ôn tối đa 3 dạng). | unit, e2e |
| LVL-07 | Bài tiểu học trong Math Dojo trả lời bằng cách bấm 1 trong 4 lựa chọn, chấm ngay, hiện đáp án đúng và cách giải, nút Next luôn thấy trọn trên điện thoại, kể cả khi có khung động viên; kết quả gửi `/api/attempts` như bài khác (`game` math, `skill` là mã dạng) và vào lịch ôn. Level toán lớp 1–6 thì không có khởi động 百ます, vì bảng đó có số âm. | e2e |
| LVL-08 | Science Quiz, STEM Reading, Logic Lab, Code Quest: tầng bố mẹ đã đặt có viền và chữ "Your level" ở màn chọn, thay cho gợi ý tự động; các tầng khác vẫn bấm được. Sửa 27/12: ở Code Quest và Logic Lab mới, viền và chữ nằm ở vùng, ở tập (số n là tầng n). | e2e |
| LVL-09 | Memory Match: đặt level thì mọi chủ đề chia bài ở đúng tầng đó và không tự lên xuống; tầng tự động đã lưu không bị đổi. | e2e |
| LVL-10 | Bản đồ Brain Battle: vùng của level đã đặt và các vùng thấp hơn mở sẵn chặng 1, bản đồ mở đúng ở vùng đó. Bé lớp 1–3 chưa đặt level thì bắt đầu ở 小4 (không bị khóa hết). Vùng bé đã mở bằng sao vẫn mở. | unit, e2e |
| LVL-11 | Thẻ Math Dojo ở sảnh ghi đúng lớp của level toán (ví dụ 算数道場・小3); bé lớp 7–9 chưa đặt level thì thẻ như cũ. | e2e |
| LVL-12 | Bé không tự đổi được level: không API nào của bé ghi `levels`. Sửa hồ sơ của nhà khác trả 404 (GGL-14). Chưa đăng nhập `/admin` hay chưa mở khóa `/bo-me` thì không ghi gì. | unit |

## Bảo mật và dữ liệu cá nhân

Chỉ lưu thêm các số level do bố mẹ chọn, cùng dòng với hồ sơ, xóa theo hồ sơ. Không thêm khóa hay biến môi trường.

## Câu hỏi còn mở

- Khoa học và bài đọc cho lớp 1–6, Daily Challenge theo lớp: làm sau nếu chủ dự án muốn.
