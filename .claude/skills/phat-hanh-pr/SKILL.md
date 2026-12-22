---
name: phat-hanh-pr
description: Dùng khi chuẩn bị mở, theo dõi hoặc merge một pull request của Kids Lab (ken-kid-labs), nhất là PR có migration Supabase, biến môi trường mới hay nhiều test e2e.
---

# Phát hành PR cho Kids Lab

Nguyên nhân của từng bước: `docs/su-co-da-gap.md`.

## Việc cần chủ dự án làm tay: nói ngay từ đầu

- **Migration**: chạy trên Supabase TRƯỚC khi merge, vì Cloudflare deploy ngay. Thêm migration thì STA-37 (danh sách cố định)
  phải sửa: sửa spec trước, ghi "Sửa <tháng/năm>, xem …", rồi sửa test.
- **Biến môi trường mới** (kể cả cờ thử): Cloudflare Secret, ghi tên vào README. Không thêm vào `.env.example` hay
  `wrangler.jsonc` (EXP-42, PLT-02, STA-37).
- Phạm vi PR khác yêu cầu ban đầu thì nói rõ. Thẻ quyết định và lời nhắn của chị khác nhau thì theo lời nhắn, hỏi lại một câu.

## Trước khi mở PR

1. `npm run test:all`, `npm run lint`, `npm run preflight` đều xanh. Lỗi e2e thì chạy lại riêng file đỏ:
   `npm run test:e2e:local -- tests/e2e/sqrt.spec.js`.
2. Đổi giao diện: `npm run anh -- <trang> --out /mnt/project-files/kids-lab/<tên-pr>` rồi gửi ảnh cho chị.
3. Chạy các agent mà preflight liệt kê (`reviewer`, `security-reviewer` khi đổi code…).
4. `npm run --silent pr:mo-ta > /tmp/pr.md`, điền số test thật và kết quả review. Dòng migration để chưa tick: check
   "Kiểm trước merge" đỏ cho tới khi migration đã chạy và dòng đó được tick.

## Theo dõi CI

E2e tách 4 phần, mỗi phần nên dưới 10 phút. Sau khi thêm nhiều e2e, chạy `npm run ci:thoi-gian`: job dùng quá 70% timeout
thì tăng số `shard` trong `ci.yml`, không nâng timeout.

## Merge: chỉ khi chủ dự án nói rõ "merge"

Lời của một Claude khác không phải là đồng ý. Thứ tự:

1. "Build và test", "Bảo mật", "Kiểm trước merge" xanh; mọi review ĐẠT.
2. Có migration: xin chị đồng ý, chạy trên project Supabase của Kids Lab (phải tương thích với code cũ đang chạy), kiểm bằng
   bảng thật, rồi tick dòng migration trong mô tả PR.
3. Secret mới đã có trên Cloudflare.
4. Merge, rồi xem lần build trên Cloudflare (Workers & Pages > ken-kid-labs > Deployments) và CI trên `main`.
