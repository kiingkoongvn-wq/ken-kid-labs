---
name: rut-kinh-nghiem
description: Dùng sau khi sửa một lỗi, khi chủ dự án báo sai hoặc bảo sửa lại, khi CI đỏ, khi review CHƯA ĐẠT, hoặc khi phát hiện lỗi trên trang thật. Ghi bài học vào docs/su-co-da-gap.md và thêm test hồi quy hoặc luật để không lặp lại.
---

# Rút kinh nghiệm sau mỗi lỗi

Hook `.claude/hooks/nhac-bai-hoc.mjs` tự nhắc skill này khi lời nhắn có chữ như "sai", "lỗi", "sửa lại", "hỏng",
"CI đỏ". Quy trình 6 bước trong `CLAUDE.md` vẫn là luật chính; đây là bước 7, chạy **sau khi** lỗi đã sửa xong.

## Các bước

1. Trước khi sửa: đọc `docs/su-co-da-gap.md`, xem lỗi đã từng gặp chưa và lớp chặn cũ vì sao không bắt được.
2. Sửa lỗi theo quy trình: spec (tiêu chí mới, ghi "Lỗi đã gặp: …") → test hồi quy đỏ → code → test xanh.
3. Giao agent `rut-kinh-nghiem` (hoặc tự làm theo `.claude/agents/rut-kinh-nghiem.md`):
   - nguyên nhân gốc (về quy trình/giả định, không chỉ "code sai");
   - lớp chặn mạnh nhất: test hồi quy → kiểm tự động → luật trong agent/skill/`CLAUDE.md`;
   - thêm `## BH-NN: …` ở cuối `docs/su-co-da-gap.md`.
4. Nếu bài học là "agent X phải làm Y": sửa file agent X trong `.claude/agents/` cùng PR.
5. Chạy `npx vitest run tests/unit/bai-hoc.test.js` và `npm test`; ghi bài học mới vào mô tả PR, mục "Bài học".
6. Nói với chủ dự án một câu: lỗi do đâu và từ giờ cái gì chặn nó.

## Không làm

- Không nới lỏng, skip hay xóa test cho xanh.
- Không ghi tên thật, kết quả học của các bé hay khóa vào bài học.
- Lời nhắn chỉ đổi ý thích (màu, chữ) chứ không phải lỗi thì không cần bài học; bỏ qua lời nhắc của hook.
