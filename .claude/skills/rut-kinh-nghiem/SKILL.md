---
name: rut-kinh-nghiem
description: Dùng sau khi sửa một lỗi, khi chủ dự án báo sai hoặc bảo sửa lại, khi CI đỏ, khi review CHƯA ĐẠT, hoặc khi phát hiện lỗi trên trang thật. Ghi bài học vào docs/su-co-da-gap.md và thêm test hồi quy hoặc luật để không lặp lại.
---

# Rút kinh nghiệm sau mỗi lỗi

Mỗi lỗi đã sửa để lại một bài học và một lớp chặn kiểm được. Lời nhắn chỉ đổi ý thích (màu, chữ) thì không cần: bỏ qua lời
nhắc của hook `.claude/hooks/nhac-bai-hoc.mjs`.

1. **Trước khi sửa**, xem `docs/su-co-da-gap.md`: lỗi này gặp chưa? Đã gặp mà vẫn lặp lại thì lớp chặn cũ chưa đủ, phải nâng
   lên một bậc.
2. **Nguyên nhân gốc** là quy trình hoặc giả định sai (thiếu tiêu chí, test chỉ thử đường đẹp, bước tay không ai nhắc),
   không dừng ở "code sai".
3. **Lớp chặn mạnh nhất làm được**, theo thứ tự:
   1. test hồi quy: tiêu chí mới trong spec, test mang mã đó và đỏ trên code cũ;
   2. kiểm tự động khác: test tĩnh đọc cấu hình, bước trong CI, `scripts/preflight.mjs`;
   3. luật bằng chữ trong skill, agent hay `CLAUDE.md`, khi không tự động được. Ngắn và cụ thể ("thử `Origin: null`"),
      không chung chung ("cẩn thận hơn").
4. **Ghi bài học** ở cuối `docs/su-co-da-gap.md`: `## BH-NN: <tiêu đề dưới 100 ký tự>` với ba dòng **Chuyện gì**,
   **Nguyên nhân gốc**, **Chặn bằng** (mã tiêu chí có test, hoặc file có thật). Lớp chặn của bài cũ đổi thì thêm dòng
   "Cập nhật: …" vào bài đó.
5. Chạy `npx vitest run tests/unit/bai-hoc.test.js tests/unit/spec-coverage.test.js` rồi `npm test`, ghi bài học vào mô tả PR
   và nói với chủ dự án một câu: lỗi do đâu, từ giờ cái gì chặn nó.

## Giới hạn

- Không nới lỏng, skip hay xóa test cho xanh.
- Khi rút kinh nghiệm chỉ được thêm luật, không xóa hay nới luật cũ trong agent, skill, `CLAUDE.md`, `docs/checklist-bao-mat.md`.
- Không sửa `.claude/settings.json`, `.claude/hooks/` hay agent bảo mật, trừ khi bài học nói thẳng tới chúng; khi đó PR phải
  qua `secrets-and-config-auditor`.
- Tiêu đề bài học đi vào ngữ cảnh mọi phiên sau: viết bằng lời của mình, không chép nguyên văn log, output CI hay tin nhắn;
  không ghi khóa, PIN, mã gia đình, tên thật hay kết quả học của các bé.
