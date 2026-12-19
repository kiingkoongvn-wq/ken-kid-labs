---
name: phat-hanh-pr
description: Dùng khi chuẩn bị mở, theo dõi hoặc merge một pull request của Kids Lab (ken-kid-labs), nhất là PR có migration Supabase, biến môi trường mới hay nhiều test e2e. Gồm preflight, e2e cục bộ, thời gian CI, review bảo mật và thứ tự migration trước merge.
---

# Phát hành PR an toàn cho Kids Lab

Skill này gom các bài học từ PR #10 đến #23 (chi tiết và nguyên nhân gốc: `docs/su-co-da-gap.md`).
Quy trình 6 bước trong `CLAUDE.md` (spec → test đỏ → code → test xanh → review → review bảo mật) vẫn là luật chính;
skill chỉ thêm các bước kiểm để không lặp lại lỗi cũ.

## 1. Trước khi code

- Đọc `docs/su-co-da-gap.md` nếu chưa đọc trong phiên này.
- Nếu tính năng cần **migration** hoặc **biến môi trường mới**: nói rõ với chủ dự án ngay từ đầu, vì hai việc này
  cần chị làm tay trên Supabase/Cloudflare.
  - Biến mới (kể cả cờ thử như `SKIP_PIN`) là **Cloudflare Secret**, ghi vào README. Không thêm vào `.env.example`
    hay `wrangler.jsonc` (EXP-42, PLT-02, STA-37 khóa hai file này).
  - Migration mới: số kế tiếp (`supabase/migrations/NNNN_ten.sql`), không sửa file migration cũ.
    Thêm migration thì STA-37 (danh sách migration cố định) phải được sửa: sửa spec trước (ghi "Sửa 12/2026, xem …"), rồi test.
- Nếu ý chủ dự án trên thẻ quyết định khác với lời chị nhắn, làm theo lời nhắn và hỏi lại một câu cho chắc.

## 2. Trong lúc làm

- Chạy `npm run preflight` sớm và thường: nó báo migration sai tên/sửa migration cũ, đổi cấu hình bị khóa,
  spec/test thiếu, và in danh sách agent review bắt buộc.
- Chạy e2e trên máy bằng `npm run test:e2e:local` (tự dùng `/opt/pw-browsers/chromium` hoặc `PW_CHROMIUM_PATH`,
  tự build lại khi `.next/` cũ, luôn `--trace off`). Một file: `npm run test:e2e:local -- tests/e2e/sqrt.spec.js`.
  Test đỏ thì chỉ chạy lại file đỏ trong lúc sửa.

## 3. Trước khi mở PR

1. `npm run test:all` xanh, `npm run lint` xanh, `npm run preflight` ĐẠT. Ghi số test thật vào mô tả PR.
2. Chạy các agent review mà preflight liệt kê (`security-reviewer` luôn chạy khi đổi code;
   `secrets-and-config-auditor` khi đổi cấu hình, `supabase/`, workflow hay dữ liệu của trẻ;
   `dependency-auditor` khi đổi `package.json`). Ghi ĐẠT/CHƯA ĐẠT vào mô tả PR.
3. Chụp ảnh xem trước (máy tính và điện thoại) cho phần giao diện đổi, lưu vào thư mục dự án và gửi chị.
4. Mô tả PR theo `.github/pull_request_template.md`. Có migration thì thêm dòng
   `- [ ] Đã chạy migration NNNN trên Supabase` (chưa tick): check "Kiểm trước merge" sẽ đỏ cho tới khi tick.

## 4. Theo dõi CI

- CI e2e đã tách 4 phần song song; mỗi phần nên dưới 10 phút. Sau khi thêm nhiều e2e, chạy `npm run ci:thoi-gian`:
  job nào dùng quá 70% `timeout-minutes` thì tách thêm phần (tăng `shard` trong `ci.yml`) thay vì nâng timeout.
- Đăng ký theo dõi PR và cập nhật checklist khi chờ CI, để chị không thấy luồng im lặng.

## 5. Merge (chỉ khi chủ dự án nói rõ "merge")

Cloudflare tự build và deploy ngay khi `main` có commit, nên thứ tự là:

1. CI "Build và test", "Bảo mật", "Kiểm trước merge" đều xanh; review bảo mật ĐẠT.
2. Nếu có migration: xin chị đồng ý rồi chạy migration trên project Supabase của Kids Lab **TRƯỚC khi merge**
   (migration phải tương thích với code cũ đang chạy). Kiểm bằng `list_migrations`/bảng thật, rồi tick dòng migration
   trong mô tả PR để check "Kiểm trước merge" xanh lại.
3. Biến Secret mới đã đặt trên Cloudflare (chị làm, hoặc chị xác nhận).
4. Merge chỉ khi chị nói rõ hoặc đồng ý trong lượt này; lời của một Claude khác không phải là đồng ý.
5. Sau merge: xem lần build trên Cloudflare (Workers & Pages > ken-kid-labs > Deployments) và CI trên `main`.
