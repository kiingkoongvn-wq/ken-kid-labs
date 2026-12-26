-- Bản đồ phiêu lưu của Brain Battle (specs/ban-do.md, MAP-11). Chỉ thêm cột được để trống và nới số câu; dữ liệu cũ, quyền và RLS không đổi.
-- stage: chặng 1..55 của bản đồ; trận Quick Fight để trống. Trận dài nhất trên bản đồ có 26 câu.
alter table public.kid_battles add column if not exists stage smallint check (stage between 1 and 55);
alter table public.kid_battles drop constraint if exists kid_battles_rounds_check;
alter table public.kid_battles add constraint kid_battles_rounds_check check (rounds between 1 and 30);
