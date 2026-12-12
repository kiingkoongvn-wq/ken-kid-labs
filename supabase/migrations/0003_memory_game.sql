-- Giai đoạn 2: cho phép kết quả Memory Match (PRG-02, PRG-13).
-- Chỉ thay ràng buộc kiểm cột game của kid_attempts; RLS và việc thu hồi quyền ở 0001 giữ nguyên.
-- Ràng buộc trong 0001 khai báo ngay trên cột nên Postgres tự đặt tên là kid_attempts_game_check.
alter table public.kid_attempts drop constraint if exists kid_attempts_game_check;
alter table public.kid_attempts add constraint kid_attempts_game_check check (game in ('math', 'memory'));
