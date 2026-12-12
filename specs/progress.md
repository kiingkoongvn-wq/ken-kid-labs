# Spec: Ghi kết quả và lịch ôn ngắt quãng

- **Mã tiền tố:** `PRG`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `lib/server/progress.ts`, `lib/game/schedule.ts`, `lib/game/queue.ts`, `app/api/attempts`,
  `app/api/reviews`, `supabase/migrations/`

## Mục tiêu

Mỗi bài bé làm được ghi vào Supabase theo hồ sơ, để biết bé hay sai dạng nào, sai kiểu gì, và tự xếp lịch luyện lại
những dạng còn yếu (1 → 3 → 7 → 14 → 30 ngày).

## Ngoài phạm vi

- Biểu đồ và trang phân tích cho phụ huynh (giai đoạn 2).
- Ghi kết quả của Memory Match, Science Quiz (giai đoạn 2, 3).

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| PRG-01 | Khi gửi `POST /api/attempts` có phiên bé với 1–20 kết quả hợp lệ thì Supabase nhận các dòng `kid_attempts` mang `profile_id` lấy từ cookie (bỏ qua `profile_id` nếu body có gửi) và API trả 200. | unit |
| PRG-02 | Mỗi kết quả phải đúng định dạng: `game` là `math`, `skill` và `template` khớp `^[a-z0-9_.]{1,40}$`, `tier` 1–3, `answer` tối đa 40 ký tự, `correct` boolean, `error_code` khớp `^[a-z_]{1,40}$` hoặc null, `step` 1–2 hoặc null, `time_ms` 0–3600000, `params` là object số nguyên tối đa 8 khóa. Sai một kết quả hoặc quá 20 kết quả thì trả 400 và không ghi gì. | unit |
| PRG-03 | Không có phiên bé thì `POST /api/attempts` và `GET /api/reviews` trả 401 và không gọi Supabase. | unit |
| PRG-04 | Dòng ghi vào Supabase không chứa IP, User-Agent hay header nào của request. Không file nào trong `lib/server/` ngoài bộ giới hạn số lần đọc `CF-Connecting-IP`. | unit |
| PRG-05 | Lịch ôn: trả lời đúng thì mức ôn tăng 1 (tối đa 5) và ngày ôn tiếp theo cách 1, 3, 7, 14, 30 ngày theo mức; sai thì về mức 1, ôn lại ngày mai; dạng ở mức 4 trở lên là "thuộc". Ngày tính theo giờ Nhật. | unit |
| PRG-06 | Sau khi ghi kết quả, `kid_reviews` được cập nhật (upsert theo `profile_id` + `skill`) theo PRG-05, áp lần lượt từng kết quả trong lô, và chỉ cho hồ sơ trong cookie. Trả lời đúng khi dạng chưa tới ngày ôn (`due_on` sau hôm nay) thì giữ nguyên mức và ngày ôn, để làm nhiều bài cùng dạng trong một ngày không nhảy mức; trả lời sai thì luôn về mức 1. | unit |
| PRG-07 | `GET /api/reviews` trả các dạng đến hạn ôn (ngày ôn ≤ hôm nay giờ Nhật) của đúng hồ sơ trong cookie, tối đa 50 dòng. | unit |
| PRG-08 | Trình duyệt giữ kết quả chưa gửi trong hàng đợi `localStorage`; gửi theo lô tối đa 20; gửi lỗi thì giữ lại để gửi sau; hàng đợi giữ tối đa 200 kết quả mới nhất. | unit |
| PRG-09 | Supabase lỗi hoặc không gọi được thì API trả 502 với thông báo chung, không lộ nội dung lỗi của Supabase. | unit |
| PRG-10 | `supabase/migrations/` tạo 3 bảng `kid_profiles`, `kid_attempts`, `kid_reviews` bật RLS, không có policy, thu hồi mọi quyền của `anon`, `authenticated`; có ràng buộc độ dài khớp PRG-02 và PRF-12; khóa ngoại tới `kid_profiles` có `on delete cascade`. | unit |

## Bảo mật và dữ liệu cá nhân

Chỉ lưu kết quả học tập theo mã hồ sơ. Không IP, không User-Agent. Phụ huynh xóa hồ sơ thì mọi kết quả bị xóa.
