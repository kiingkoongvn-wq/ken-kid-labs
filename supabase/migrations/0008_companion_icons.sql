-- Icon nhân vật do bố mẹ tải lên ở /admin (ICO-01). Mỗi ô (nhân vật, dạng) một ảnh PNG/JPEG/WebP đã làm sạch, lưu base64.
-- RLS bật, không có policy, anon/authenticated không có quyền; chỉ service_role (máy chủ) đọc và ghi.
create table public.companion_icons (
  name text not null check (name in ('Aquo', 'Fuwa', 'Mebu', 'Pip')),
  stage smallint not null check (stage between 1 and 3),
  mime text not null check (mime in ('image/png', 'image/jpeg', 'image/webp')),
  data text not null check (char_length(data) <= 300000),
  updated_at timestamptz not null default now(),
  primary key (name, stage)
);

alter table public.companion_icons enable row level security;
revoke all on table public.companion_icons from anon, authenticated;
grant select, insert, update, delete on table public.companion_icons to service_role;
