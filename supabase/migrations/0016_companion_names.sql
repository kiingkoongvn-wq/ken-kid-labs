-- Tên tự đặt cho 12 nhân vật ở /admin (ICO-13). Chỉ thêm bảng mới, không sửa dữ liệu cũ; code đang chạy vẫn dùng được.
-- RLS bật, không có policy, anon/authenticated không có quyền; chỉ service_role (máy chủ) đọc và ghi.
create table public.companion_names (
  name text not null check (name in ('Aquo', 'Fuwa', 'Mebu', 'Pip')),
  stage smallint not null check (stage between 1 and 3),
  label text not null check (char_length(label) between 1 and 20),
  updated_at timestamptz not null default now(),
  primary key (name, stage)
);

alter table public.companion_names enable row level security;
revoke all on table public.companion_names from anon, authenticated;
grant select, insert, update, delete on table public.companion_names to service_role;
