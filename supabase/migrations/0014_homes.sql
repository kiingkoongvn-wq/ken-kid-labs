-- Mỗi email bố mẹ một nhà (specs/dang-nhap-google.md, GGL-19). Chỉ thêm, không xóa hay sửa dữ liệu cũ; code đang chạy vẫn dùng được.
-- Bảng không chứa địa chỉ thư hay mã tài khoản nào: danh sách ai thuộc nhà nào nằm trong Secret trên Cloudflare.
-- Bảng mới bật RLS, không có policy, anon/authenticated không có quyền; chỉ service_role (máy chủ Kids Lab) đọc và ghi.

create table public.kid_homes (
  home smallint primary key check (home between 1 and 99),
  pin_hash text check (pin_hash like 'pbkdf2-sha256$%'),
  failed_attempts smallint not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

alter table public.kid_homes enable row level security;
revoke all on table public.kid_homes from anon, authenticated;
grant select, insert, update, delete on table public.kid_homes to service_role;

-- Nhà 1: nhà của mã gia đình. Mọi hồ sơ đang có thuộc nhà này nhờ giá trị mặc định.
insert into public.kid_homes (home) values (1);

alter table public.kid_profiles add column home smallint not null default 1 references public.kid_homes (home);
create index kid_profiles_home on public.kid_profiles (home, created_at);
