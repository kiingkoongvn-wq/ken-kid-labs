-- Tầng 5 "Chuyên gia" (MHA-11): Science ghi tier 5 vào kid_attempts. Chỉ nới ràng buộc tier; RLS và quyền giữ nguyên.
alter table public.kid_attempts drop constraint if exists kid_attempts_tier_check;
alter table public.kid_attempts add constraint kid_attempts_tier_check check (tier between 1 and 5);
