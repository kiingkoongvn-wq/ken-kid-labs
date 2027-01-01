# Spec: Các mức test và sân tập

## Bối cảnh

Trước đây mọi test gọi server đều giả lập `fetch`, nên không test nào thấy cơ sở dữ liệu thật: lỗi khóa PIN khi gửi nhiều mã cùng lúc
(PRF-23) lọt qua hơn 1.200 test xanh. Test cũng nằm chung một thư mục, nên muốn chạy riêng một loại thì không được.

Bốn mức:

| Mức | Thư mục | Kiểm gì | Khi nào chạy |
|---|---|---|---|
| UT | `tests/unit/` | logic thuần, nội dung, cấu hình | mọi PR |
| IT | `tests/it/` | route handler, `lib/server/`, worker; `fetch` giả lập | mọi PR |
| E2E | `tests/e2e/` | trang thật trong trình duyệt, `/api/*` giả lập | mọi PR |
| ST | `tests/st/` | server thật, Postgres thật, mọi migration, hồ sơ giả | 3:00 sáng giờ Nhật mỗi đêm, và khi bấm chạy tay |

**Sân tập** là bản Kids Lab chạy trên máy (hoặc trên máy của GitHub) với Postgres và PostgREST trong Docker. ST và các agent phá thử dùng nó.

## Tiêu chí chấp nhận

| Mã | Tiêu chí | Test |
|---|---|---|
| HTH-01 | File test có import `lib/server/`, `app/` hay `worker/` nằm ở `tests/it/`, còn lại ở `tests/unit/`; `npm test` chạy cả hai | unit |
| HTH-02 | Sân tập chỉ nghe và chỉ nối trong máy này; mọi khóa là giá trị giả cố định, biến trong `.env*` bị đặt rỗng; hồ sơ là hồ sơ giả | unit + st |
| HTH-03 | Ảnh Docker của sân tập ghim theo digest; Postgres là bản 17 như project Supabase thật (17.12 ngày 29/12/2026). Supabase nâng bản lớn thì sửa cả ở đây | unit |
| HTH-04 | Đóng sân tập thì container và mạng của nó bị xóa hết, kể cả khi bấm Ctrl+C lúc đang mở dở; không động tới container khác | st |
| HTH-05 | Sau mọi migration, bảng nào cũng bật RLS và `anon`, `authenticated` không có quyền nào | st |
| HTH-06 | Bé đăng nhập, ghi kết quả, đọc lại được lịch sử và thống kê | st |
| HTH-07 | Chưa đăng nhập thì mọi API trong `app/api/` (trừ `session/`) trả 401, API mới tự được kiểm; bé không vào được hồ sơ nhà khác, không ghi được vào hồ sơ bé khác | st |
| HTH-08 | 12 mã PIN sai gửi cùng lúc: chỉ 5 mã được kiểm, rồi hồ sơ bị khóa (PRF-23) | st |
| HTH-09 | Cùng một kết quả gửi 6 lần cùng lúc chỉ ghi một dòng | st |
| HTH-10 | Nhiều máy lưu tiến độ cùng số bản thì đúng một máy được, các máy khác nhận 409 | st |
| HTH-11 | Hai bé cùng vào một phòng đấu thì chỉ một bé vào được | st |
| HTH-12 | Nhà tự đăng ký chỉ ghi được 1.000 dòng mỗi ngày | st |
| HTH-13 | ST chạy mỗi đêm lúc 3:00 giờ Nhật (18:00 UTC); workflow không dùng secret nào | unit |
| HTH-14 | Bấm chạy tay thì có 4 ô tick UT, IT, ST, E2E, ô nào tick mới chạy. Không job nào ở đây trùng tên một check bắt buộc của `main`, nên chạy tay không thay được CI | unit |
| HTH-15 | Có lệnh riêng cho từng mức: `test:ut`, `test:it`, `test:st`, và `san-tap` để mở sân thử tay | unit |

## Ngoài phạm vi

- ST không chạy trên mọi PR và không chặn merge. PR đụng `supabase/` hay cách ghi dữ liệu thì chạy `npm run test:st` hoặc tick ô ST.
- Đăng nhập Google chưa nằm trong ST: sân tập chỉ dùng mã gia đình và PIN.
- Sân tập chạy `next start`, không chạy `worker/`: giới hạn số lần đăng nhập theo IP do `tests/cf/` kiểm.
- Sân tập không giống hẳn Supabase: không có Auth, Storage, và PostgREST có thể khác bản.
