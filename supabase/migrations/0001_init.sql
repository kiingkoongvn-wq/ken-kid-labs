-- Kids Lab: hồ sơ các bé, kết quả từng bài, lịch ôn (specs/profiles.md, specs/progress.md).
-- Chạy trong SQL Editor của project Supabase riêng cho Kids Lab. Chỉ máy chủ (khóa bí mật) được đọc/ghi:
-- bật RLS, không tạo policy nào, thu hồi mọi quyền của anon/authenticated.
-- Dữ liệu tối thiểu: không IP, không thông tin trình duyệt, không email, không ngày sinh.

create table public.kid_profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 1 and 20),
  grade smallint not null check (grade between 7 and 9),
  color text not null check (color in ('mint', 'pink', 'sky', 'sun', 'grape', 'coral')),
  pin_hash text not null check (pin_hash like 'pbkdf2-sha256$%'),
  failed_attempts smallint not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table public.kid_attempts (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.kid_profiles (id) on delete cascade,
  game text not null check (game in ('math')),
  skill text not null check (skill ~ '^[a-z0-9_.]{1,40}$'),
  template text not null check (template ~ '^[a-z0-9_.]{1,40}$'),
  tier smallint not null check (tier between 1 and 3),
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  step smallint check (step between 1 and 2),
  answer text not null check (char_length(answer) <= 40),
  correct boolean not null,
  error_code text check (error_code ~ '^[a-z_]{1,40}$'),
  time_ms integer not null check (time_ms between 0 and 3600000),
  hint_used boolean not null default false,
  created_at timestamptz not null default now()
);
create index kid_attempts_profile_created on public.kid_attempts (profile_id, created_at desc);
create index kid_attempts_profile_skill on public.kid_attempts (profile_id, skill);

create table public.kid_reviews (
  profile_id uuid not null references public.kid_profiles (id) on delete cascade,
  skill text not null check (skill ~ '^[a-z0-9_.]{1,40}$'),
  level smallint not null check (level between 1 and 5),
  due_on date not null,
  updated_at timestamptz not null default now(),
  primary key (profile_id, skill)
);
create index kid_reviews_due on public.kid_reviews (profile_id, due_on);

alter table public.kid_profiles enable row level security;
alter table public.kid_attempts enable row level security;
alter table public.kid_reviews enable row level security;

revoke all on table public.kid_profiles from anon, authenticated;
revoke all on table public.kid_attempts from anon, authenticated;
revoke all on table public.kid_reviews from anon, authenticated;
