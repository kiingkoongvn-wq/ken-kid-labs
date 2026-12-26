-- Đấu 2 người trong Brain Battle (specs/duel.md, DAU-11). Chỉ thêm; code đang chạy vẫn dùng được.
-- profile_id là bé tạo phòng (ở duel_rooms) hay bé trả lời (ở duel_answers), để dùng chung giới hạn lượng ghi của 0015.
create table public.duel_rooms (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.kid_profiles (id) on delete cascade,
  guest_id uuid references public.kid_profiles (id) on delete cascade,
  subject text not null check (subject in ('math', 'science', 'mix', 'english', 'vietnamese')),
  host_level smallint not null check (host_level between 1 and 3),
  guest_level smallint check (guest_level between 1 and 3),
  host_fighter text not null check (host_fighter ~ '^[a-z]{1,20}$'),
  guest_fighter text check (guest_fighter ~ '^[a-z]{1,20}$'),
  seed integer not null,
  host_seen timestamptz not null default now(),
  guest_seen timestamptz,
  start_at timestamptz,
  winner text check (winner in ('host', 'guest', 'draw')),
  host_hp smallint check (host_hp between 0 and 100),
  guest_hp smallint check (guest_hp between 0 and 100),
  ended_at timestamptz,
  ranked boolean not null default false,
  created_at timestamptz not null default now()
);
create index duel_rooms_open on public.duel_rooms (host_seen) where guest_id is null;
create index duel_rooms_ranked on public.duel_rooms (ended_at desc) where ranked;
-- Mỗi bé nhiều nhất một phòng đang chờ, kể cả khi hai lượt tạo tới cùng lúc (DAU-05).
create unique index duel_rooms_one_waiting on public.duel_rooms (profile_id) where guest_id is null and winner is null;

create table public.duel_answers (
  room_id uuid not null references public.duel_rooms (id) on delete cascade,
  round smallint not null check (round between 0 and 14),
  side text not null check (side in ('host', 'guest')),
  profile_id uuid not null references public.kid_profiles (id) on delete cascade,
  pick smallint not null check (pick between 0 and 3),
  at_ms integer not null check (at_ms >= 0),
  primary key (room_id, round, side)
);

alter table public.duel_rooms enable row level security;
alter table public.duel_answers enable row level security;
revoke all on table public.duel_rooms, public.duel_answers from anon, authenticated;
grant select, insert, update, delete on table public.duel_rooms, public.duel_answers to service_role;

create trigger duel_rooms_cap before insert on public.duel_rooms for each row execute function public.kid_write_cap();
create trigger duel_answers_cap before insert on public.duel_answers for each row execute function public.kid_write_cap();
