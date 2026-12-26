# Spec: đấu 2 người trong Brain Battle

- **Mã tiền tố:** `DAU`
- **Trạng thái:** đang làm (27/12/2026)
- **File liên quan:** `lib/game/duel.ts`, `lib/server/duel.ts`, `app/api/duel/route.ts`, `components/Duel.tsx`, `app/battle/duel/page.tsx`, `supabase/migrations/0017_duel.sql`

## Mục tiêu

Hai bé trên hai máy vào phòng chờ rồi đấu trực tiếp bằng câu hỏi. Kết quả và số trận thắng được lưu để làm bảng xếp hạng.
Chủ dự án chọn ghép được cả với người ngoài nhà, nên người nhà khác chỉ thấy một biệt hiệu do máy đặt, không thấy biệt danh.

## Ngoài phạm vi

Chat, đấu hơn hai người, mã phòng riêng, trang bị của bản đồ.

## Cách làm

Máy chủ giữ đề, chấm và tính máu. Hai máy hỏi máy chủ mỗi giây (không dùng Durable Objects, không đổi cấu hình Cloudflare).
Trạng thái trận được tính lại từ giờ bắt đầu và các câu trả lời đã lưu, nên không cần đồng hồ chạy ở máy chủ.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| DAU-01 | Mỗi bé có 100 máu, 15 câu, cùng môn nhưng theo mức mình chọn. Chỉ một bé đúng thì bé kia mất 8–16 máu (nhanh hơn thì đau hơn). Hai bé chung một đồng hồ, lấy câu dài hơn. Biệt hiệu không dùng số 69, 88. Cả hai đúng thì bé nhanh hơn (tính theo phần thời gian đã dùng) ra đòn, bé kia đỡ và chỉ mất 2. Cả hai sai hay hết giờ thì không ai mất máu. Ba câu đúng liền là tuyệt chiêu ×1,5. | unit |
| DAU-02 | Câu sang câu sau khi cả hai đã trả lời hoặc hết giờ, có 5 giây xem đáp án (câu tìm từ sai hiện cả cách viết đúng; câu cuối xem ở màn kết quả). Hết máu là thua; hết 15 câu thì ai còn nhiều máu hơn thắng, bằng nhau là hòa. | unit |
| DAU-03 | Máy bé không bao giờ nhận đáp án đúng hay lời giải của câu chưa xong, cũng không nhận seed của trận. | unit |
| DAU-04 | Mỗi bé mỗi câu chỉ trả lời được một lần, chỉ trong giờ của câu đó; giờ trả lời tính bằng giờ máy chủ; trễ tới 0,7 giây vẫn nhận, câu thiếu trả lời đóng sau hết giờ 2 giây. Máy chủ từ chối thì màn hình báo và cho bấm lại. | unit |
| DAU-05 | Bé tạo phòng (mỗi bé nhiều nhất một phòng chờ). Phòng chờ hiện cho bé khác khi chủ phòng còn đang mở trang. Chỉ một bé vào được (chiến binh phải có thật); vào là đếm ngược. | unit |
| DAU-06 | Chỉ hai bé trong phòng đọc, trả lời và rời được phòng đó; người khác nhận 404. Chưa đăng nhập thì 401; POST từ trang khác thì 403. | unit |
| DAU-07 | Một bé mất kết nối quá 30 giây khi đang đấu, hoặc bấm rời trận, thì bé kia thắng. | unit |
| DAU-08 | Trận xong thì người thắng và máu còn lại được ghi một lần vào `duel_rooms`. | unit |
| DAU-09 | Bảng xếp hạng đếm trận thắng, nhiều nhất 10 dòng. Chỉ tính trận mà cả hai bé trả lời ít nhất 3 câu; thắng cùng một bạn chỉ tính tối đa 3 lần mỗi ngày. | unit |
| DAU-10 | Bé nhà khác chỉ thấy biệt hiệu do máy đặt (ở phòng chờ, trong trận, trên bảng xếp hạng); bé cùng nhà thấy biệt danh. API không trả mã hồ sơ của ai. | unit |
| DAU-11 | Migration 0017: hai bảng bật RLS, chỉ `service_role` có quyền, xóa hồ sơ thì xóa theo, có giới hạn lượng ghi cho nhà tự đăng ký. | unit |
| DAU-12 | Từ Brain Battle bấm "2 Players" để vào phòng chờ; tạo phòng, vào phòng, trả lời và xem kết quả được trên máy tính và điện thoại, không cuộn ngang, nút cao ít nhất 44 px. | e2e |
