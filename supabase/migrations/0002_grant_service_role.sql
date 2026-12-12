-- Bảo đảm service_role (khóa bí mật mà máy chủ Kids Lab dùng) có quyền trên 3 bảng, kể cả khi project Supabase
-- tắt "Grant API access to new tables automatically". anon/authenticated vẫn không có quyền gì (xem 0001).
grant select, insert, update, delete on table public.kid_profiles to service_role;
grant select, insert, update, delete on table public.kid_attempts to service_role;
grant select, insert, update, delete on table public.kid_reviews to service_role;
grant usage, select on sequence public.kid_attempts_id_seq to service_role;
