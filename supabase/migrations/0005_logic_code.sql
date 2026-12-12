-- Giai đoạn 3b: cho phép kết quả Logic Lab và Code Quest (PRG-02, PRG-16).
-- Chỉ thay ràng buộc kiểm cột game của kid_attempts; RLS và việc thu hồi quyền ở 0001 giữ nguyên.
alter table public.kid_attempts drop constraint if exists kid_attempts_game_check;
alter table public.kid_attempts add constraint kid_attempts_game_check check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code'));
