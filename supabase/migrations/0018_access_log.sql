-- Nhật ký truy cập để kiểm tra khi cần (specs/nhat-ky-truy-cap.md). Chỉ thêm bảng mới, code đang chạy vẫn dùng được.
-- Có IP nên giữ 90 ngày, xóa theo hồ sơ; RLS bật, không policy, chỉ service_role (máy chủ Kids Lab) đọc và ghi.
create table public.kid_access (
  profile_id uuid not null references public.kid_profiles (id) on delete cascade,
  day date not null,
  ip text not null check (char_length(ip) between 2 and 45),
  user_agent text not null check (char_length(user_agent) <= 300),
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (profile_id, day, ip, user_agent)
);
create index kid_access_day on public.kid_access (day);

alter table public.kid_access enable row level security;
revoke all on table public.kid_access from anon, authenticated;
grant select, insert, update, delete on table public.kid_access to service_role;

create function public.kid_access_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  -- Các lượt ghi cùng một bé đi lần lượt, nên gửi song song không vượt được trần (AUD-07).
  perform pg_advisory_xact_lock(hashtextextended('kid_access:' || new.profile_id::text, 0));
  -- Máy đã ghi trong ngày: cho qua để câu lệnh ghi cập nhật giờ cuối.
  if exists (select 1 from public.kid_access a where a.profile_id = new.profile_id and a.day = new.day and a.ip = new.ip and a.user_agent = new.user_agent) then
    return new;
  end if;
  -- Dọn dòng quá 90 ngày (AUD-06). Lượt khác đang dọn thì thôi, tránh chờ nhau.
  if pg_try_advisory_xact_lock(hashtextextended('kid_access:clean', 0)) then
    delete from public.kid_access where day <= (now() at time zone 'Asia/Tokyo')::date - 90;
  end if;
  if (select count(*) from public.kid_access a where a.profile_id = new.profile_id and a.day = new.day) >= 20 then
    return null;
  end if;
  return new;
end;
$$;

create trigger kid_access_guard before insert on public.kid_access for each row execute function public.kid_access_guard();

-- Dọn mỗi ngày lúc 03:17 giờ Nhật, kể cả khi không ai chơi (AUD-06). Postgres không có pg_cron (máy thử) thì bỏ qua, còn trigger ở trên.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('kid_access_clean', '17 18 * * *', $job$delete from public.kid_access where day <= (now() at time zone 'Asia/Tokyo')::date - 90$job$);
  else
    raise notice 'Khong co pg_cron: chi don khi co luot ghi moi';
  end if;
end;
$do$;
