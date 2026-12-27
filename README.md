# Kids Lab (ken-kid-labs)

Ứng dụng rèn luyện trí não và toán 小1–中2 kiểu Nhật cho các bé trong gia đình: khởi động 百ます計算, 例題 → 類題
từng bước, chẩn đoán lỗi, lịch ôn 1/3/7/14/30 ngày. Next.js trên Cloudflare Workers (OpenNext), dữ liệu ở một project
Supabase riêng. Quy trình làm việc: `CLAUDE.md`. Đặc tả: `specs/`.

## Cài đặt lần đầu (bố mẹ làm một lần)

1. **Supabase:** tạo project mới, mở SQL Editor, chạy lần lượt các file trong `supabase/migrations/`.
   Project đã cài từ giai đoạn 1: chạy thêm `supabase/migrations/0003_memory_game.sql` trong SQL Editor (cho phép
   ghi kết quả Memory Match); chưa chạy thì API trả 502 khi lưu ván Memory Match.
   Giai đoạn 3a: chạy thêm `supabase/migrations/0004_science_daily.sql` trong SQL Editor (cho phép ghi kết quả
   Science Quiz và Daily Challenge); chưa chạy thì API trả 502 khi lưu các kết quả đó.
   Giai đoạn 3b: chạy thêm `supabase/migrations/0005_logic_code.sql` trong SQL Editor (cho phép ghi kết quả
   Logic Lab và Code Quest); chưa chạy thì API trả 502 khi lưu các kết quả đó.
   Giai đoạn 3c: chạy thêm `supabase/migrations/0006_reading.sql` trong SQL Editor (cho phép ghi kết quả
   STEM Reading); chưa chạy thì API trả 502 khi lưu các kết quả đó.
   Tháng 12/2026: chạy thêm `supabase/migrations/0009_stickers_spelling.sql` (sticker và tiến độ Quái Vật Tiếng Việt lưu
   trên máy chủ, cho phép ghi kết quả chính tả); chưa chạy thì `/api/stickers`, `/api/spelling` trả 502 và kết quả Quái Vật
   không lưu được (game vẫn chơi bằng bản trên máy).
   Mùa 2: chạy thêm `supabase/migrations/0010_tier_five.sql` (cho phép ghi kết quả tầng 5 của Science Quiz); chưa chạy thì API
   trả 502 khi lưu các kết quả đó và hàng đợi kết quả trên máy của bé bị kẹt.
   Lưu mọi tiến độ: chạy thêm `supabase/migrations/0011_save_all.sql` **trước** khi deploy bản này; chưa chạy thì API trả 502 khi
   lưu mọi kết quả (cột `client_id` chưa có), kết quả nằm chờ trong hàng đợi trên máy của bé; `/history` và trang tiến bộ từng bé ở `/admin` cũng báo lỗi.
   Brain Battle môn Tiếng Anh, Tiếng Việt: chạy thêm `supabase/migrations/0012_battle_subjects.sql` **trước** khi deploy bản này; chưa chạy
   thì `/api/battles` trả 502 cho cả lô có trận của hai môn này, kể cả trận môn cũ gửi cùng lô, và các trận nằm chờ trên máy của bé.
   Bản đồ của Brain Battle: chạy thêm `supabase/migrations/0013_adventure_map.sql` **trước** khi deploy bản này; chưa chạy thì
   `/api/battles` và `/history` trả 502 (cột `stage` chưa có), các trận nằm chờ trên máy của bé.
   Đăng nhập Google: chạy thêm `supabase/migrations/0014_homes.sql` **trước** khi deploy bản này; chưa chạy thì danh sách hồ sơ và đăng nhập
   của bé trả 502 (cột `home` chưa có).
   Mở đăng nhập cho mọi Gmail: chạy thêm `supabase/migrations/0015_open_signup.sql` **trước** khi deploy. Đổi `SESSION_SECRET` thì các nhà tự
   tạo mất liên kết với email (bố mẹ đăng nhập lại sẽ được nhà mới).
   Đặt tên nhân vật: chạy thêm `supabase/migrations/0016_companion_names.sql` **trước** khi deploy bản này; chưa chạy thì trang icon ở
   `/admin` báo lỗi và game dùng tên mặc định.
   Nhật ký truy cập: chạy thêm `supabase/migrations/0018_access_log.sql` **trước** khi deploy bản này; chưa chạy thì bé vẫn chơi được nhưng
   không có nhật ký.
   Lớp 1–9 và level từng trò: chạy thêm `supabase/migrations/0019_kid_levels.sql` **trước** khi deploy bản này; chưa chạy thì đăng nhập của bé,
   `/bo-me` và `/admin` báo lỗi (cột `levels` chưa có). Lùi về bản trước thì đừng sửa hồ sơ bé lớp 1–6 ở `/bo-me`: form cũ chỉ có lớp 7–9.
2. **Cloudflare:** Workers & Pages > Create > Import repository `ken-kid-labs`. Build command `npm run cf:build`,
   deploy command `npx wrangler deploy`.
3. **Biến Secret** (Settings > Variables and Secrets, loại Secret; mẫu trong `.env.example`):
   - `SUPABASE_URL`, `SUPABASE_SECRET_KEY`: lấy ở Supabase > Settings > API.
   - `ADMIN_PASSWORD`: mật khẩu trang `/admin`, ít nhất 12 ký tự.
   - `SESSION_SECRET`: chuỗi ngẫu nhiên ít nhất 32 ký tự (ví dụ `openssl rand -base64 48`).
   - `FAMILY_CODE`: mã gia đình bé nhập một lần trên mỗi máy, ít nhất 8 ký tự.
   - `SKIP_PIN` (tùy chọn, chỉ để thử nghiệm): đặt `1` thì chọn hồ sơ là vào luôn, không hỏi PIN; mã gia đình vẫn cần.
     Xóa biến này trước khi các bé dùng thật: PIN bật lại và các phiên đã vào không cần PIN hết hiệu lực (PRF-16..20).
   - Đăng nhập Google cho bố mẹ (tùy chọn, `specs/dang-nhap-google.md`); thiếu `GOOGLE_CLIENT_ID` hay `GOOGLE_CLIENT_SECRET` thì chỉ dùng mã gia đình.
     Đã bật Google thì phải đăng nhập mới chơi: mã gia đình tắt, bé chọn hồ sơ là vào, không hỏi PIN. `GOOGLE_HOMES` phải ghi email bố mẹ ở nhà 1 thì mới thấy hồ sơ cũ.
     Gmail nào cũng đăng nhập được và tự có một nhà riêng (số từ 100, tối đa 500 nhà):
     - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: tạo ở Google Cloud > Google Auth Platform > Clients, loại Web application, Authorized redirect
       URI là `https://<trang>/api/session/google/callback`.
     - `GOOGLE_OPEN` (tùy chọn): đặt `0` thì đóng đăng ký, chỉ email trong `GOOGLE_HOMES` vào được. Đang mở thì bỏ email khỏi danh sách không chặn được người đó
       (họ đăng nhập lại được và nhận nhà mới, trống). Nhà tự tạo bị giới hạn 1000 dòng ghi mỗi ngày (bảng `kid_usage`) và 300 000 dòng cộng dồn cho tất cả nhà tự tạo. Chạm trần tổng thì dọn các dòng cũ trong `kid_usage` ở Supabase.
     - `GOOGLE_HOMES` (tùy chọn khi mở đăng ký): email nào vào nhà nào, mỗi dòng (hoặc cách nhau bằng `;`) một nhà: số nhà, dấu `:`, các email. Ví dụ `1: me@gmail.com, bo@gmail.com`.
       Nhà 1 là nhà của mã gia đình và các hồ sơ cũ. Bỏ email khỏi danh sách là máy đó hết vào được, dữ liệu của bé vẫn còn. Số của nhà đã bỏ
       thì đừng dùng lại cho nhà khác khi chưa xóa các hồ sơ và đặt lại mã PIN bố mẹ của nhà cũ ở `/admin`.
       Đã có nhà 2 trở lên thì không lùi về bản trước 0014: bản cũ không lọc theo nhà nên mã gia đình thấy các bé của mọi nhà.
4. Nhà đăng nhập Google tự thêm con ở `/bo-me` (đặt mã PIN bố mẹ 6 số ở lần đầu; quên thì đặt lại ở `/admin`). Hoặc vào `/admin`, tạo hồ sơ cho từng bé (biệt danh, lớp 1–9, level từng trò, màu, PIN 4–6 số).

## Dữ liệu của bé

- Ghi: hồ sơ (biệt danh, lớp, level từng trò, màu, PIN đã băm), từng bài làm (dạng, tầng, câu trả lời, đúng/sai, mã lỗi, thời gian),
  lịch ôn từng dạng; sticker đã mở (mã sticker, số lần); tiến độ Quái Vật Tiếng Việt (biệt danh dũng sĩ bé tự đặt, màu khăn,
  sao, xu, thẻ, mã các câu vừa trượt).
- Ghi thêm từ migration 0011 (`specs/luu-db.md`): tiến độ mọi trò (tầng, sao, kỷ lục, chuỗi ngày, đoạn đã đọc), từng trận Brain Battle và từng câu
  trong trận. Migration 0013 thêm số chặng của bản đồ vào từng trận; số sao từng chặng, vật phẩm và đồ đang đeo nằm trong tiến độ (`specs/ban-do.md`). `localStorage` chỉ là bản sao để chơi khi mất mạng, cùng lựa chọn tắt tiếng của máy (`kl_sound`, không gắn với bé nào). Mỗi máy có một mã ngẫu nhiên 8 ký tự, chỉ để cộng số trận từ nhiều máy.
- Đăng nhập Google chỉ hỏi email để biết vào nhà nào, không lưu email hay mã tài khoản Google. Bảng `kid_homes` chỉ có số nhà, mã PIN bố mẹ đã băm
  và dấu mã hóa của email (nhà tự tạo). Trang `/privacy` nói điều này bằng tiếng Việt và tiếng Anh.
- Nhật ký truy cập (`specs/nhat-ky-truy-cap.md`): bảng `kid_access` ghi địa chỉ IP, trình duyệt và giờ mở hồ sơ của từng bé để kiểm tra khi cần. Gộp theo ngày,
  tối đa 20 dòng mỗi bé mỗi ngày, giữ 90 ngày (job `kid_access_clean` của `pg_cron` xóa mỗi ngày; xem `select * from cron.job`). Chỉ xem được ở `/admin` (trang tiến bộ của từng bé).
- Không ghi: email, vị trí, ngày sinh, ảnh.
- Giữ tới khi bố mẹ xóa hồ sơ ở `/admin`; xóa hồ sơ là xóa luôn trên máy chủ mọi kết quả, nhật ký truy cập, tiến độ, trận đấu, lịch ôn, sticker (`on delete cascade`). Bản sao trên máy của bé thì xóa bằng cách xóa dữ liệu trang trong trình duyệt.
- Trang `/parents` giải thích điều này bằng tiếng Việt.

## Lệnh

Xem mục "Lệnh" trong `CLAUDE.md` (`npm ci`, `npm test`, `npm run test:all`, `npm run cf:build`…).
