## Kế hoạch

Giữ một trong hai dòng và tick. Việc nhỏ là sửa chữ, CSS hay lỗi đã rõ kết quả đúng.

- [ ] Kế hoạch đã duyệt: … (link)
- [ ] Việc nhỏ: … (lý do)

## Thay đổi

- …

## Spec và test

- Spec: `specs/….md`, mã tiêu chí: `XXX-01..NN`
- [ ] Đã có test đỏ trước khi code (mã tiêu chí trong tên test)
- [ ] Kết quả test: `npm run test:all` (unit … pass, e2e … pass), `npm run preflight` ĐẠT

## Review bảo mật

- `security-reviewer`: ĐẠT / CHƯA ĐẠT
- `secrets-and-config-auditor` (nếu đổi cấu hình, `supabase/`, workflow): ĐẠT / CHƯA ĐẠT / không cần
- `dependency-auditor` (nếu đổi `package.json`): ĐẠT / CHƯA ĐẠT / không cần

## Trước khi merge

Cloudflare deploy ngay khi merge, nên mọi việc dưới đây phải xong TRƯỚC khi bấm Merge.

- [ ] Không có migration mới (xóa dòng này nếu có), hoặc:
- [ ] Đã chạy migration NNNN trên Supabase trước khi merge
- [ ] Biến môi trường mới (nếu có) đã đặt làm Cloudflare Secret, không đổi `.env.example`/`wrangler.jsonc`
- [ ] Ảnh xem trước (máy tính và điện thoại) đã gửi chủ dự án
- [ ] Chủ dự án đã nói "merge"
