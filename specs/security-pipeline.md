# Spec: Review bảo mật bắt buộc trước khi merge

- **Mã tiền tố:** `SCP`
- **Trạng thái:** đã duyệt (giai đoạn 1)
- **File liên quan:** `.claude/agents/security-*.md`, `.claude/agents/secrets-and-config-auditor.md`,
  `.claude/agents/dependency-auditor.md`, `CLAUDE.md`, `docs/checklist-bao-mat.md`, `.github/workflows/security.yml`,
  `.github/workflows/codeql.yml`, `.github/dependabot.yml`, `.gitleaks.toml`

## Mục tiêu

Mọi thay đổi lên `main` đều được soát bảo mật hai lớp: agent review theo checklist (người/AI đọc diff) và
bước tự động trong CI (lỗ hổng thư viện, khóa lộ, lỗi bảo mật trong code).

## Ngoài phạm vi

- Không tự động sửa lỗ hổng (`npm audit fix --force`) trong CI.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SCP-01 | Có 3 agent `security-reviewer`, `secrets-and-config-auditor`, `dependency-auditor` trong `.claude/agents/`, mỗi file có frontmatter `name` (trùng tên file), `description`, `tools`. | unit |
| SCP-02 | `security-reviewer` và `secrets-and-config-auditor` chỉ đọc: `tools` không có `Write`, `Edit` hay `NotebookEdit`. | unit |
| SCP-03 | `security-reviewer` dẫn tới `docs/checklist-bao-mat.md` và nêu đủ OWASP Top 10 (A01 tới A10). | unit |
| SCP-04 | `docs/checklist-bao-mat.md` có đủ mục A01 tới A10 và các mục riêng: Supabase/RLS, route handler (Next.js), cookie và phiên, CSRF, XSS, khóa bí mật, header bảo mật, dữ liệu IP (APPI/GDPR), thư viện phụ thuộc. | unit |
| SCP-05 | `CLAUDE.md` ghi bước review bảo mật là bắt buộc trước khi merge và nêu tên cả 3 agent bảo mật. | unit |
| SCP-06 | CI có workflow bảo mật chạy trên mọi pull request và commit vào `main`, gồm `npm audit --audit-level=high` (chặn lỗ hổng mức high/critical). | unit |
| SCP-07 | CI quét khóa lộ bằng gitleaks trên toàn bộ lịch sử git (`fetch-depth: 0`), tải bản gitleaks ghim phiên bản và kiểm sha256 trước khi chạy. | unit |
| SCP-08 | (Sửa 12/2026, xem SCP-11.) Mọi workflow chỉ xin quyền `contents: read`, trừ `security-events: write` ở mức job trong workflow CodeQL; không dùng `pull_request_target`, và mọi action đều ghim phiên bản (không `@main`, `@master`, `@latest`). | unit |
| SCP-09 | `.gitleaks.toml` dùng luật mặc định và thêm luật cho khóa Supabase `sb_secret_…`; luật bắt được khóa dài giả lập nhưng không bắt khóa giả `sb_secret_fake` trong test. Luật biến bí mật có giá trị (`kids-env-secret`) bắt cả `SUPABASE_SECRET_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET` và `FAMILY_CODE`. | unit |
| SCP-10 | `.github/dependabot.yml` bật cập nhật hằng tuần cho `npm` và `github-actions`. | unit |
| SCP-11 | CI chạy CodeQL trên mọi pull request, mỗi commit vào `main` và hằng tuần, quét code `javascript-typescript` và workflow `actions`. Quyền ghi duy nhất là `security-events: write` (để gửi kết quả vào tab Security), đặt ở job, không ở mức trên cùng. | unit |

## Bảo mật và dữ liệu cá nhân

- Agent bảo mật không bao giờ in giá trị khóa tìm được: chỉ ghi `file:dòng` và loại khóa, rồi yêu cầu xoay khóa.
- gitleaks chạy với `--redact` để log CI không chứa khóa.
- Workflow bảo mật không cần secret nào của repo.

## Câu hỏi còn mở

- Repo đã công khai (23/12/2026) nên bật được ruleset cho `main`: chủ dự án bấm trên GitHub (xem
  `docs/chan-deploy-khi-test-do.md`). Sau khi CodeQL chạy ổn, có đưa vào danh sách check bắt buộc không?
