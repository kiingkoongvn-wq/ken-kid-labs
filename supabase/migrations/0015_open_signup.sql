-- Mở đăng nhập cho mọi Gmail (specs/dang-nhap-google.md, GGL-24). Chỉ nới và thêm, code đang chạy vẫn dùng được.
-- owner_tag là dấu HMAC của email bằng khóa bí mật của máy chủ: không lưu email hay mã tài khoản.
alter table public.kid_homes drop constraint kid_homes_home_check;
alter table public.kid_homes add constraint kid_homes_home_check check (home between 1 and 32767);
alter table public.kid_homes add column owner_tag text unique;

-- Chặn người lạ làm đầy cơ sở dữ liệu (GGL-29): đếm dòng ghi của nhà tự tạo (số từ 100) theo ngày.
create table public.kid_usage (
  home smallint not null,
  day date not null,
  n integer not null,
  primary key (home, day)
);

alter table public.kid_usage enable row level security;
revoke all on table public.kid_usage from anon, authenticated;
grant select, insert, update on table public.kid_usage to service_role;

create function public.kid_write_cap() returns trigger language plpgsql set search_path = '' as $$
declare
  h smallint;
  used integer;
begin
  select home into h from public.kid_profiles where id = new.profile_id;
  if h is null or h < 100 then
    return new;
  end if;
  insert into public.kid_usage as u (home, day, n) values (h, current_date, 1)
    on conflict (home, day) do update set n = u.n + 1 returning u.n into used;
  if used > 1000 or (select sum(n) from public.kid_usage) > 300000 then
    raise exception 'kl_quota' using errcode = '54000';
  end if;
  return new;
end;
$$;

create trigger kid_attempts_cap before insert on public.kid_attempts for each row execute function public.kid_write_cap();
create trigger kid_battles_cap before insert on public.kid_battles for each row execute function public.kid_write_cap();
create trigger kid_reviews_cap before insert on public.kid_reviews for each row execute function public.kid_write_cap();
