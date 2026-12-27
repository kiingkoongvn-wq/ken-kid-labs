-- Lớp 1–9 và level riêng từng trò do bố mẹ chọn (specs/level.md, LVL-01). Chỉ nới và thêm, không sửa dữ liệu cũ; code đang chạy vẫn dùng được.
-- levels: ví dụ {"math": 6, "science": 2}; trò không có trong đó là "Tự động". RLS và quyền của bảng giữ nguyên.
alter table public.kid_profiles drop constraint if exists kid_profiles_grade_check;
alter table public.kid_profiles add constraint kid_profiles_grade_check check (grade between 1 and 9);
alter table public.kid_profiles add column if not exists levels jsonb not null default '{}'::jsonb check (jsonb_typeof(levels) = 'object') check (octet_length(levels::text) <= 300);
