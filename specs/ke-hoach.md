# Spec: Duyệt kế hoạch trước khi làm

- **Mã tiền tố:** `KHD`
- **Trạng thái:** đã duyệt (29/12/2026)
- **File liên quan:** `scripts/preflight.mjs`, `scripts/ke-hoach.mjs`, `scripts/pr-mo-ta.mjs`, `.claude/hooks/ke-hoach.mjs`,
  `.claude/settings.json`, `.claude/skills/lam-tinh-nang/SKILL.md`, `.github/workflows/pr-checklist.yml`,
  `.github/pull_request_template.md`, `CLAUDE.md`

## Mục tiêu

Việc lớn chỉ bắt đầu khi chủ dự án đã xem và duyệt yêu cầu, phần không làm và kế hoạch. Lỗi đã gặp (BH-41): Claude coi lời giao việc
là đã duyệt và làm luôn một việc nhiều PR.

- **Việc lớn (phải duyệt):** tính năng mới, đổi cách chơi, đổi database hay dữ liệu của bé, đổi CI hay harness, việc cần từ 2 PR.
- **Việc nhỏ (làm luôn):** trả lời câu hỏi, sửa chữ hay CSS, sửa lỗi đã rõ kết quả đúng, merge khi chủ dự án nói "merge".

## Ngoài phạm vi

- Không kiểm được chủ dự án đã duyệt thật hay chưa: hook và CI chỉ kiểm là có ghi. Chốt cuối là chủ dự án nói "merge".
- Hook không bắt được việc sửa file bằng lệnh shell; CI vẫn kiểm.
- Diff không cho biết hết việc nào lớn: tính năng mới chỉ sửa file có sẵn hay chỉ ở `components/` mà ghi "Việc nhỏ" thì check vẫn xanh.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| KHD-01 | Khi PR đổi `app/`, `lib/`, `components/`, `worker/`, `scripts/`, `supabase/`, `content/`, `.github/`, `.claude/`, `.mcp.json` hay `CLAUDE.md` mà mô tả không có dòng đã tick `Kế hoạch đã duyệt: <link>` hay `Việc nhỏ: <lý do>` thì check "Kiểm trước merge" đỏ. Link là trang trên claude.ai hoặc file có thật trong `specs/`; dòng mẫu để nguyên `…` và dòng trong chú thích HTML không tính. PR chỉ đổi tài liệu, spec hay test thì không cần. | unit |
| KHD-02 | Khi PR ghi "Việc nhỏ" mà đổi `supabase/`, `.github/`, hook hay cài đặt trong `.claude/`, `.mcp.json`, thêm hay xóa agent, skill, thêm file (hay chuyển file từ chỗ khác tới) trong `app/`, `lib/game/` hay `content/` thì vẫn đỏ và nói rõ lý do. Sửa agent hay skill có sẵn thì không tính là việc lớn. | unit |
| KHD-03 | PR do `dependabot[bot]` mở thì không cần kế hoạch. Tên người mở lấy từ GitHub qua biến môi trường, không lấy từ mô tả PR. | unit |
| KHD-04 | `npm run ke-hoach -- --duyet <link>` hay `-- --viec-nho "<lý do>"` ghi cho nhánh đang đứng vào `.git/ke-hoach.json`; thiếu link hay lý do thì báo lỗi và không ghi. Nhánh khác không dùng chung; không đứng ở nhánh nào thì không ghi được. `npm run pr:mo-ta` điền sẵn dòng này nhưng không tự tick. | unit |
| KHD-05 | Khi nhánh chưa ghi kế hoạch, Claude dùng Edit, Write hay NotebookEdit vào một file ở KHD-01 thì hook từ chối và nói cách làm đúng. Đã ghi rồi, hoặc sửa file khác (spec, test, tài liệu, ngoài repo), thì hook im lặng. Worktree được kiểm theo nhánh của nó. | unit |
| KHD-06 | Hook gặp đầu vào hỏng hay không có git thì thoát 0 và im lặng; không in giá trị biến môi trường. | unit |
| KHD-07 | `CLAUDE.md`, skill `lam-tinh-nang` và mẫu PR nêu bước duyệt kế hoạch; skill nói lời giao việc ("làm đi", "thực hiện") không phải là duyệt khi chủ dự án chưa thấy kế hoạch. | unit |

## Bảo mật và dữ liệu cá nhân

- Hook và lệnh chỉ đọc stdin, git và `.git/ke-hoach.json`; không gọi mạng, không chạy qua shell, không đọc khóa.
- Mô tả PR và tên người mở là dữ liệu không tin cậy: chỉ đi qua biến môi trường và so bằng regex.

## Câu hỏi còn mở

- Chưa có.
