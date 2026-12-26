-- Brain Battle thêm môn Tiếng Anh, Tiếng Việt (specs/battle.md, BTL-28). Chỉ nới danh sách môn được ghi; không đụng dữ liệu, quyền hay RLS.
alter table public.kid_battles drop constraint if exists kid_battles_subject_check;
alter table public.kid_battles add constraint kid_battles_subject_check check (subject in ('math', 'science', 'mix', 'english', 'vietnamese'));
