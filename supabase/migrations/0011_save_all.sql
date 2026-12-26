-- Lưu mọi tiến độ và lịch sử (specs/luu-db.md, SAV-01). Chỉ thêm, không xóa hay sửa dữ liệu cũ; code đang chạy vẫn dùng được.
-- Bảng mới bật RLS, không có policy, anon/authenticated không có quyền; chỉ service_role (máy chủ Kids Lab) đọc và ghi.

-- 1. Từng câu trong trận Brain Battle; client_id để gửi lại không thành hai dòng (dòng cũ để trống).
alter table public.kid_attempts drop constraint if exists kid_attempts_game_check;
alter table public.kid_attempts add constraint kid_attempts_game_check check (game in ('math', 'memory', 'science', 'daily', 'logic', 'code', 'reading', 'spelling', 'battle'));
alter table public.kid_attempts add column client_id uuid;
alter table public.kid_attempts add constraint kid_attempts_client_id_key unique (client_id);

-- 2. Tiến độ mọi trò của một bé, JSON đã làm sạch ở máy chủ. rev tăng mỗi lần ghi để hai máy không đè lên nhau.
create table public.kid_progress (
  profile_id uuid primary key references public.kid_profiles (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object') check (octet_length(data::text) <= 60000),
  rev integer not null default 1 check (rev >= 1),
  updated_at timestamptz not null default now()
);

alter table public.kid_progress enable row level security;
revoke all on table public.kid_progress from anon, authenticated;
grant select, insert, update, delete on table public.kid_progress to service_role;

-- 3. Từng trận Brain Battle; id do máy của bé tạo để gửi lại không thành hai trận.
create table public.kid_battles (
  id uuid primary key,
  profile_id uuid not null references public.kid_profiles (id) on delete cascade,
  subject text not null check (subject in ('math', 'science', 'mix')),
  level smallint not null check (level between 1 and 3),
  fighter text not null check (fighter ~ '^[a-z]{1,20}$'),
  foe text not null check (foe ~ '^[a-z]{1,20}$'),
  result text not null check (result in ('won', 'lost', 'draw')),
  hp smallint not null check (hp between 0 and 100),
  foe_hp smallint not null check (foe_hp between 0 and 100),
  rounds smallint not null check (rounds between 1 and 15),
  correct smallint not null check (correct between 0 and rounds),
  best_streak smallint not null check (best_streak between 0 and rounds),
  played_at timestamptz not null default now()
);
create index kid_battles_profile_played on public.kid_battles (profile_id, played_at desc);

alter table public.kid_battles enable row level security;
revoke all on table public.kid_battles from anon, authenticated;
grant select, insert, update, delete on table public.kid_battles to service_role;
