# Spec: Lưu mọi tiến độ và lịch sử vào cơ sở dữ liệu

- **Mã tiền tố:** `SAV`
- **Trạng thái:** đợt 1 của "Cập nhật hệ thống" (26/12/2026). Đợt 2 (đăng nhập Google) và đợt 3 (đấu 2 người) có spec riêng khi làm
- **File liên quan:** `supabase/migrations/0011_save_all.sql`, `lib/game/save.ts` (làm sạch và gộp, logic thuần), `lib/game/battle.ts`
  (`toAttempts`, `toBattleRow`), `lib/game/history.ts`, `lib/server/save.ts`, `lib/server/battles.ts`, `lib/server/history.ts`,
  `lib/server/admin.ts`, `lib/game/queue.ts`, `components/saveSync.ts`, `components/History.tsx`, `app/api/save`, `app/api/battles`, `app/api/history`, `app/history`

## Mục tiêu

Bé đăng nhập trên máy nào cũng thấy đúng tầng, sao, kỷ lục, chuỗi ngày và thành tích của mình. Mỗi trận Brain Battle và từng câu
trong trận được lưu lại. `localStorage` chỉ còn là bản tạm để chơi khi mất mạng.

## Ngoài phạm vi

- Đăng nhập Google, đấu 2 người (đợt 2, 3).
- Xu, sticker, tiến độ Quái Vật Tiếng Việt: đã lưu ở máy chủ từ trước (STK-16, QVT-26, MHA-21), không đổi đường lưu.
- Lịch sử từng trận Brain Battle trước bản này: máy chỉ giữ tổng số nên chỉ chuyển được tổng số.
- Kỷ lục 百ます cũ (`kl_hyakumasu_best`) lưu chung cả máy, không biết của bé nào: bỏ, tính lại theo từng bé.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SAV-01 | `0011_save_all.sql` thêm game `battle` vào ràng buộc `kid_attempts.game`, thêm cột `client_id` (uuid, duy nhất, được để trống), tạo `kid_progress` và `kid_battles` có `profile_id` trỏ tới `kid_profiles` `on delete cascade`, bật RLS, không policy, thu hồi quyền `anon`/`authenticated`, chỉ cấp cho `service_role`. Không xóa hay sửa dữ liệu, không sửa `0001`..`0010`. Code cũ vẫn chạy sau khi migration đã chạy. | unit |
| SAV-02 | `cleanSave(raw)` nhận dữ liệu không tin cậy và luôn trả đủ các mục (science, code, logic, reading, daily, best, levels, memory, math, battle, warmup): giá trị hỏng về mặc định, khóa lạ bị bỏ, không giữ chữ nào ngoài mã cố định. | unit |
| SAV-03 | `mergeSave(máy chủ, máy bé, bản đã khớp lần trước)`: tầng đã mở, sao, kỷ lục, tầng đã báo lấy số lớn hơn; đoạn đã đọc và dạng toán đã học gộp cả hai; 百ます lấy thời gian nhanh hơn. Gộp lại lần nữa không đổi kết quả. | unit |
| SAV-04 | Tầng của Math Dojo và Memory Match có thể xuống: chỉ một bên đổi so với bản đã khớp thì lấy bên đổi (kể cả xuống tầng); cả hai cùng đổi thì lấy tầng cao hơn. | unit |
| SAV-05 | (Sửa 12/2026, SLP-02: máy chạy nhanh không làm mất chuỗi đang lưu; trang tính ngày theo giờ máy chủ.) Daily: ngày chơi mới hơn được giữ; hai máy chơi các ngày liền nhau thì chuỗi ngày nối lại, chơi ở máy khác vẫn tính là đã chơi hôm nay. Ngày ở tương lai (đồng hồ một máy chạy nhanh) được máy chủ ghi là hôm qua: chuỗi ngày còn, và máy khác vẫn chơi được hôm nay. | unit |
| SAV-06 | Số trận thắng, thua, hòa cộng từ mọi máy. Đồng bộ lại nhiều lần, kể cả khi phản hồi lần trước bị mất, thì không cộng hai lần. | unit |
| SAV-07 | (Sửa 12/2026, RBT-12, DET-11: thiếu mục `robot` hay `cases` cũng vậy.) (Sửa 12/2026, MAP-10: bản gửi lên thiếu mục `map` thì máy chủ đọc bản đang lưu trước để giữ sao.) `GET /api/save` trả `{ id, rev, save }` của bé trong cookie (chưa có thì `rev` 0, `save` null). `PUT /api/save { id, rev, save }` làm sạch rồi ghi khi `rev` khớp, trả `rev` mới; `rev` cũ hoặc `id` không phải bé trong cookie → 409, không ghi. | unit |
| SAV-08 | `/api/save`, `/api/battles`, `/api/history`: không cookie → 401 và không gọi Supabase; ghi từ nguồn khác → 403; body sai hoặc quá dài → 400; Supabase lỗi → 502 với thông báo chung. Mã hồ sơ dùng để đọc và ghi luôn lấy từ cookie, nên bé này không đọc hay ghi được dữ liệu của bé khác. | unit |
| SAV-09 | (Sửa 12/2026, MAP-11: trận trên bản đồ có thêm `stage`; trận Quick Fight để trống.) `POST /api/battles { id, battles }` (1–20 trận) ghi `kid_battles`: môn, mức, chiến binh, quái vật, thắng/thua/hòa, máu hai bên, số câu, số đúng, chuỗi dài nhất, giờ chơi (đồng hồ máy bé sai, tức giờ ở tương lai hoặc trước 12/2026, thì lấy giờ máy chủ). Gửi lại cùng trận thì không thêm dòng. | unit |
| SAV-10 | `POST /api/attempts` nhận thêm `ids` (uuid, cùng số lượng với `attempts`): ghi vào `client_id`, gửi lại cùng mã thì không thêm dòng. Không có `ids` thì chạy như cũ (PRG-01). Hàng đợi trên máy gắn mã cho từng kết quả. | unit |
| SAV-11 | Mở sảnh hay mở một game thì tiến độ được đồng bộ trước khi hiện màn chọn; máy chủ lỗi, hay chờ quá 3 giây, thì vẫn chơi được bằng bản trên máy và lần sau đồng bộ lại. Rời trang thì gửi bản mới nhất; máy khác vừa ghi (409) thì đọc lại, gộp rồi gửi lại. | unit, e2e |
| SAV-12 | Đang đồng bộ mà cookie đã là của bé khác thì không ghi gì lên máy chủ hay vào bản trên máy. Kết quả trong hàng đợi của bé này cũng không được ghi cho bé kia: `/api/attempts` nhận `id`, khác cookie → 409 và hàng đợi còn nguyên. | unit |
| SAV-13 | Xong một trận Brain Battle (cả ba mức; thắng, thua, hòa) thì gửi một dòng trận và mỗi câu đã hỏi một kết quả `battle` (dạng câu, mức, đúng sai, thời gian; câu Khoa học chỉ gửi vị trí lựa chọn). Mất mạng thì giữ trong hàng đợi và gửi khi có mạng. Hai lần gửi chồng nhau (hai tab) không làm mất kết quả chưa gửi. | unit, e2e |
| SAV-14 | Câu trả lời Brain Battle được tính vào My Progress, biểu đồ và "Số câu theo game" ở `/admin`; không đụng lịch ôn. | unit |
| SAV-15 | Trang `/history` của bé (tiếng Anh, có thẻ ở sảnh): kỷ lục từng trò, 20 trận gần nhất, và các trò đã chơi theo ngày trong 14 ngày. Chưa đăng nhập, chưa có gì, và lỗi đều có thông báo. | unit, e2e |
| SAV-16 | Trang tiến bộ của một bé ở `/admin` có bảng 20 trận Brain Battle gần nhất và các dạng câu hay sai trong trận (30 ngày, từ 3 câu trở lên, đúng dưới 70%; mã dạng lạ thì bỏ qua, kể cả `battle.constructor`). Mọi chuỗi được escape. | unit |
| SAV-17 | (Sửa 12/2026, AUD-10: IP và trình duyệt nay có trong nhật ký truy cập.) `/parents` và README nói đúng những gì được lưu ở máy chủ, không còn nói các mục này chỉ ở trên máy; vẫn không lưu email. | e2e |
| SAV-18 | Kỷ lục 百ます tính riêng từng bé (`kl_hyakumasu_<mã hồ sơ>`) và theo bé sang máy khác. | unit |

## Bảo mật và dữ liệu cá nhân

Dữ liệu mới: tiến độ (số, ngày, mã cố định), từng trận và từng câu Brain Battle. Không tên, IP, User-Agent hay email. Mỗi máy có một mã
ngẫu nhiên 8 ký tự cho từng bé, chỉ để cộng số trận từ nhiều máy (SAV-06); mã này không lấy từ thông tin nào của máy và chỉ gửi khi
máy đó có trận đấu. Xóa hồ sơ thì xóa hết. Body và dữ liệu đọc từ Supabase đều qua `cleanSave`.

## Câu hỏi còn mở

Không có.
