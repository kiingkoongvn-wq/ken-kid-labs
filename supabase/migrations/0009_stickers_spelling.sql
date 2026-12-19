-- Sửa 12/2026 (STK-15, QVT-24): sticker và tiến độ Quái Vật Tiếng Việt lưu trên máy chủ; kết quả từng câu chính tả vào kid_attempts.
-- Bảng mới bật RLS, không có policy, anon/authenticated không có quyền; chỉ service_role (máy chủ Kids Lab) đọc và ghi.
-- Xóa hồ sơ thì dữ liệu của bé bị xóa theo (on delete cascade). Chạy một lần trên project Supabase của Kids Lab.

-- 1. Cho phép game "spelling" trong kid_attempts. Chỉ thay ràng buộc kiểm cột game; RLS và quyền ở 0001 giữ nguyên.
alter table public.kid_attempts drop constraint if exists kid_attempts_game_check;
alter table public.kid_attempts add constraint kid_attempts_game_check check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'spelling'));

-- 2. Sổ sticker của từng bé: mỗi sticker một dòng kèm số lần nhận.
create table public.kid_stickers (
  profile_id uuid not null references public.kid_profiles (id) on delete cascade,
  sticker text not null check (sticker in ('Aquo-1', 'Aquo-2', 'Aquo-3', 'Fuwa-1', 'Fuwa-2', 'Fuwa-3', 'Mebu-1', 'Mebu-2', 'Mebu-3', 'Pip-1', 'Pip-2', 'Pip-3')),
  count smallint not null check (count between 1 and 999),
  updated_at timestamptz not null default now(),
  primary key (profile_id, sticker)
);

alter table public.kid_stickers enable row level security;
revoke all on table public.kid_stickers from anon, authenticated;
grant select, insert, update, delete on table public.kid_stickers to service_role;

-- 3. Tiến độ Quái Vật Tiếng Việt: một dòng mỗi bé, JSON đã làm sạch ở máy chủ (biệt danh dũng sĩ, khăn, sao, xu, thẻ, chữ trượt).
create table public.kid_spelling (
  profile_id uuid primary key references public.kid_profiles (id) on delete cascade,
  progress jsonb not null default '{}'::jsonb check (jsonb_typeof(progress) = 'object') check (octet_length(progress::text) <= 8000),
  updated_at timestamptz not null default now()
);

alter table public.kid_spelling enable row level security;
revoke all on table public.kid_spelling from anon, authenticated;
grant select, insert, update, delete on table public.kid_spelling to service_role;
