-- Mở đăng nhập cho mọi Gmail (specs/dang-nhap-google.md, GGL-24). Chỉ nới và thêm, code đang chạy vẫn dùng được.
-- owner_tag là dấu HMAC của email bằng khóa bí mật của máy chủ: không lưu email hay mã tài khoản.
alter table public.kid_homes drop constraint kid_homes_home_check;
alter table public.kid_homes add constraint kid_homes_home_check check (home between 1 and 32767);
alter table public.kid_homes add column owner_tag text unique;
