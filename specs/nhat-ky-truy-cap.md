# Spec: Nhật ký truy cập (IP và trình duyệt) để kiểm tra khi cần

- **Mã tiền tố:** `AUD`
- **Trạng thái:** nháp (chủ dự án yêu cầu 27/12/2026: "ghi lại IP và trình duyệt của bé để audit khi cần")
- **File liên quan:** `lib/server/access-log.ts`, `lib/server/profiles.ts`, `lib/server/admin.ts`, `app/api/me/route.ts`,
  `app/api/session/login/route.ts`, `app/privacy/page.tsx`, `app/parents/page.tsx`, `supabase/migrations/0017_access_log.sql`

## Mục tiêu

Khi nghi có người lạ dùng hồ sơ của bé, người quản lý mở `/admin` và thấy hồ sơ đó được mở từ IP nào, máy và trình duyệt nào,
lúc nào. Trước bản này Kids Lab cam kết không ghi IP; nay cam kết đổi nên các trang nói về quyền riêng tư đổi theo cùng PR.

## Ngoài phạm vi

- Không ghi từng trang bé mở, không ghi vị trí, không tra IP ra địa chỉ, không gửi IP cho dịch vụ nào.
- Không ghi IP của bố mẹ ở `/bo-me` hay của người quản lý ở `/admin`.
- Không tự chặn hay cảnh báo theo IP. Không gắn IP vào từng câu trả lời.
- Không ghi lượt bị từ chối (chưa đăng nhập, sai PIN).

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| AUD-01 | Khi bé chọn hồ sơ (`POST /api/session/login` thành công) hoặc mở Kids Lab, mở một game (`GET /api/me` thành công), hoặc mở trang lịch sử (`GET /api/history` thành công) thì bảng `kid_access` có một dòng cho mỗi bộ bé, ngày (giờ Nhật), IP, trình duyệt. Mở lại trong ngày bằng cùng máy, cùng mạng thì chỉ cập nhật giờ cuối, giữ giờ đầu. Mã hồ sơ lấy từ phiên đã ký, không nhận từ body, URL hay header. | unit, sau cf:build |
| AUD-02 | IP chỉ lấy từ `CF-Connecting-IP` (Cloudflare đặt), không tin `X-Forwarded-For`; không có hoặc không giống IP thì không ghi. Trình duyệt là `User-Agent`, bỏ ký tự điều khiển, cắt còn 300 ký tự. Không ghi header nào khác. | unit |
| AUD-03 | Ghi nhật ký chạy sau khi đã trả lời (`after` của Next.js): không làm chậm và không làm hỏng việc vào chơi. Supabase lỗi thì bé vẫn vào được; log không chứa IP, trình duyệt hay mã hồ sơ. | unit |
| AUD-04 | Lượt bị từ chối (401, 403, hồ sơ của nhà khác, hồ sơ đã xóa) thì không ghi. | unit |
| AUD-05 | Migration tạo bảng `kid_access`, bật RLS, không policy, `anon`/`authenticated` không có quyền, chỉ `service_role` dùng được; xóa hồ sơ hay xóa cả nhà thì nhật ký xóa theo. Không đổi bảng cũ. | unit (nội dung SQL) |
| AUD-06 | Dòng quá 90 ngày bị xóa khỏi cơ sở dữ liệu bằng lịch chạy mỗi ngày (`pg_cron` của Supabase), kể cả khi không ai chơi; lần ghi dòng mới cũng dọn, phòng khi lịch hỏng. Dòng quá hạn không bao giờ hiện ở `/admin`. | unit (nội dung SQL, bộ lọc); trigger thử tay trên Postgres |
| AUD-07 | Mỗi bé tối đa 20 dòng mỗi ngày, chặn trong cơ sở dữ liệu kể cả khi gửi song song: đổi `User-Agent` liên tục cũng không làm đầy được. Quá 20 thì bỏ qua dòng mới, máy đã ghi trong ngày vẫn được cập nhật giờ cuối, bé vẫn chơi bình thường. | unit (nội dung SQL); trigger thử tay trên Postgres |
| AUD-08 | Trang `/admin?kid=…` có mục "Nhật ký truy cập": ngày, giờ đầu–giờ cuối (giờ Nhật), IP, tên máy và trình duyệt dễ đọc (ví dụ "Chrome trên Windows") kèm chuỗi gốc trong phần mở ra, mới nhất trước, tối đa 100 dòng. Ở điện thoại địa chỉ IP đọc được (cột rộng ít nhất 9rem), khung cuộn dùng được bằng bàn phím. Mọi giá trị được escape. Đọc nhật ký lỗi thì mục đó báo lỗi, phần còn lại của trang vẫn hiện. | unit |
| AUD-09 | Chỉ người quản lý xem được: `/bo-me`, `/api/me`, `/api/profiles` và các API khác không đọc bảng này; `/admin` chưa đăng nhập thì không đọc. | unit |
| AUD-10 | `/privacy` (hai thứ tiếng), `/parents`, `/admin` và README nói rõ: có ghi IP và trình duyệt, để làm gì, ai xem, giữ 90 ngày, xóa thế nào; không chỗ nào còn nói "không ghi IP". | e2e, unit |

## Bảo mật và dữ liệu cá nhân

- IP là dữ liệu cá nhân (GDPR), và ở đây là của trẻ em, có cả trẻ nhà khác vì Gmail nào cũng đăng nhập được. Vì vậy chỉ ghi đủ
  để trả lời "ai đã mở hồ sơ này", gộp theo ngày, giữ ngắn, chỉ `/admin` xem.
- IP không nói chắc được ai đang dùng: nhiều người chung một mạng thì chung IP, điện thoại đổi IP thường xuyên, và trình duyệt
  có thể khai sai tên. Người có phiên hợp lệ gọi thẳng API khác mà không gọi `/api/me` thì chỉ có dòng của ngày đăng nhập.
- Trần 20 dòng có thể bị lợi dụng: ai có phiên hợp lệ mà đổi trình duyệt 20 lần thì IP mới trong ngày đó không được ghi nữa. Một ngày có
  20 dòng tự nó đã là dấu hiệu bất thường.
- Thông báo: `/privacy` nói rõ trước khi ghi và trang đầu có liên kết tới đó. Mục đích chỉ là an toàn cho hồ sơ của bé, nên bản này
  không thêm ô đồng ý riêng. Đây là nhận định của người viết code, chưa có người làm luật xem.

## Câu hỏi còn mở

- Ghi mọi nhà hay chỉ nhà 1–99: đã hỏi chủ dự án, đang làm theo "mọi nhà".
