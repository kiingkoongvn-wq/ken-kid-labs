# Spec: Bộ agent đúng với Kids Lab, agent soát nội dung và giao diện, đọc code bằng codegraph

- **Mã tiền tố:** `AGT`
- **Trạng thái:** đã làm xong
- **File liên quan:** `.claude/agents/*.md`, `CLAUDE.md`, `.mcp.json`, `.gitignore`

## Mục tiêu

Agent chỉ dẫn đúng file và quy tắc của Kids Lab (không còn chỗ chép từ blog), có thêm agent soát nội dung bài học
(`content-checker`) và giao diện cho trẻ (`ui-reviewer`), và mọi agent đọc code tìm bằng codegraph trước khi mở nhiều
file, để đỡ tốn token. Test chặn agent bị cũ lại: đường dẫn nào agent nêu cũng phải có thật.

## Ngoài phạm vi

- Không đưa codegraph vào `package.json` (bộ cài khoảng 300 MB, CI và Cloudflare không cần). Cài trên máy hoặc trong
  script thiết lập môi trường cloud; không có codegraph thì agent dùng Grep/Read như cũ.
- Không commit `.codegraph/` (file graph là bản sao của code, dựng lại được).
- Agent mới chỉ đọc và báo cáo; không sửa nội dung hay giao diện.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| AGT-01 | Mọi file trong `.claude/agents/` có frontmatter `name` trùng tên file, `description` dài hơn 40 ký tự và `tools` có `Read`. | unit |
| AGT-02 | Mọi đường dẫn trong dấu `` ` `` mà agent nêu, bắt đầu bằng `tests/`, `lib/`, `components/`, `content/`, `docs/`, `specs/`, `scripts/`, `supabase/`, `.claude/`, `.github/` hoặc `worker/` (không có `<`, `*`, `NNNN`), đều có thật trong repo. Agent không còn nhắc `tests/helpers/cf.js`, `onRequest`, `components/ui`, `functions/`, `schema.sql`, Astro hay IP `203.0.113` (lỗi đã gặp: agent chép từ blog chỉ sai file). | unit |
| AGT-03 | Skill `lam-tinh-nang` nêu `tests/helpers/fake.js`, `FAKE_ENV`, `mockFetch`; `secrets-and-config-auditor` nêu `supabase/migrations/`, Cloudflare Secret và **không** bảo thêm biến vào `.env.example`; `reviewer`, `security-reviewer`, `secrets-and-config-auditor` và skill `lam-tinh-nang` nêu dữ liệu của trẻ (PIN, `FAMILY_CODE`, `SESSION_SECRET`, biệt danh, kết quả bài); `security-reviewer` vẫn cấm log và in IP (`worker/` đọc IP để giới hạn đăng nhập). | unit |
| AGT-04 | Có agent `content-checker` chỉ đọc (`tools` không có `Write`/`Edit`/`NotebookEdit`), nêu `content/science.json`, `content/reading.json`, `content/spelling.json`, `lib/game/templates.ts`, kiểm đáp án toán, thuật ngữ Nhật, chính tả tiếng Việt, và trả kết quả ĐẠT/CHƯA ĐẠT kèm vị trí. | unit |
| AGT-05 | Có agent `ui-reviewer` chỉ đọc (không `Write`/`Edit`/`NotebookEdit`), nêu máy tính và điện thoại (390), axe, ảnh chụp trong `/mnt/project-files/`, cỡ nút cho trẻ và cuộn ngang; chạy server với `FAKE_ENV` (env giả), không chụp trang admin khi máy có `.env*`/`.dev.vars` chứa khóa thật; trả ĐẠT/CHƯA ĐẠT. | unit |
| AGT-06 | `CLAUDE.md` nêu khi nào chạy `content-checker` (đổi `content/` hay `lib/game/`) và `ui-reviewer` (đổi `components/`, `app/`). | unit |
| AGT-07 | `.mcp.json` khai báo server `codegraph` (`codegraph serve --mcp`) với `env.DO_NOT_TRACK = "1"` (tắt thống kê); `.gitignore` có `.codegraph/`; `git ls-files` không có file nào trong `.codegraph/`; `CLAUDE.md` ghim `@colbymchenry/codegraph@1.6.7` và cấm `codegraph upgrade` khi chưa qua review. | unit |
| AGT-08 | `CLAUDE.md` dặn dùng `codegraph explore` (hoặc `codegraph_explore`) trước khi mở nhiều file, `codegraph impact` trước khi sửa hàm dùng chung, và dùng Grep/Read khi không có `.codegraph/`. Agent không chép lại đoạn này. | unit |

Sửa 12/2026 (xem `cong-cu.md`): `spec-writer`, `test-writer`, `implementer` gộp vào skill `lam-tinh-nang`, `rut-kinh-nghiem` chỉ còn
skill. AGT-08 chỉ kiểm `CLAUDE.md` vì agent tự nạp file này khi khởi động.

## Bảo mật và dữ liệu cá nhân

- codegraph chạy cục bộ: graph nằm trong `.codegraph/codegraph.db`, không gửi code đi đâu. Thống kê ẩn danh của nó bật
  mặc định nên phải tắt (`DO_NOT_TRACK=1` trong `.mcp.json`, `codegraph telemetry off` khi cài).
- `.codegraph/` chứa bản sao mã nguồn: không commit (AGT-07).
- File mới ở gốc repo (`.mcp.json`) thuộc diện `secrets-and-config-auditor`.

## Câu hỏi còn mở

- Chưa có.
