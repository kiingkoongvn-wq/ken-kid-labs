# Spec: Kiểm trước khi mở PR và trước khi merge (preflight)

- **Mã tiền tố:** `PFL`
- **Trạng thái:** đã duyệt (12/2026)
- **File liên quan:** `scripts/preflight.mjs`, `scripts/e2e-cuc-bo.mjs`, `scripts/ci-thoi-gian.mjs`,
  `.github/workflows/ci.yml`, `.github/workflows/pr-checklist.yml`, `.github/pull_request_template.md`,
  `.claude/skills/phat-hanh-pr/SKILL.md`, `docs/su-co-da-gap.md`, `CLAUDE.md`, `package.json`

## Mục tiêu

Các lỗi đã gặp ở PR #10 đến #23 (xem `docs/su-co-da-gap.md`) được chặn bằng máy thay vì nhớ bằng tay:
migration phải chạy trên Supabase trước khi merge (Cloudflare deploy ngay khi merge), không đổi nhầm `.env.example`
hay `wrangler.jsonc`, không sửa migration đã chạy, e2e trên CI không chạm giới hạn thời gian, e2e cục bộ không báo lỗi
giả vì bản build cũ hay thiếu Chromium, và mỗi PR có đủ mục kiểm (spec, test, review bảo mật, ảnh xem trước).

## Ngoài phạm vi

- Không tự chạy migration trên Supabase, không merge, không deploy. Script chỉ đọc repo và nhắc việc.
- Không kết nối Supabase hay Cloudflare: script không cần khóa nào và không gọi mạng (trừ `ci-thoi-gian.mjs` gọi
  `gh api` để đọc thời gian chạy CI, chỉ khi người dùng chạy tay).
- Không đồng bộ sticker giữa các thiết bị (STK-04 vẫn lưu theo trình duyệt); việc đó cần spec riêng.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| PFL-01 | `checkMigrationNames(names)` trong `scripts/preflight.mjs` báo lỗi khi một file trong `supabase/migrations/` không đúng dạng `NNNN_ten_chu_thuong.sql`, khi trùng số, hoặc khi số không liên tục từ `0001`. Danh sách migration thật của repo không có lỗi. | unit |
| PFL-02 | `checkMigrationChanges(changes)` báo lỗi khi diff **sửa, xóa hay đổi tên** một migration đã có ở nhánh gốc (migration đã chạy thì chỉ thêm file mới), và trả về danh sách số của migration **mới thêm**. | unit |
| PFL-03 | Khi có migration mới, preflight luôn cảnh báo "chạy trên Supabase TRƯỚC khi merge". Khi có nội dung PR (`PR_BODY`), mỗi số migration mới phải có một dòng đã tick dạng `- [x] … migration 0009 … Supabase`; thiếu, hoặc dòng chưa tick (`- [ ]`), thì là lỗi. | unit |
| PFL-04 | Diff đổi `.env.example` hoặc `wrangler.jsonc` thì là lỗi, thông báo nêu mã EXP-42/PLT-02 và cách đúng (biến mới là Cloudflare Secret, ghi vào README, sửa spec trước). Chỉ bỏ qua khi nội dung PR có dòng đã tick nêu tên file đó kèm chữ "duyệt". | unit |
| PFL-05 | Preflight cảnh báo (không chặn) các bẫy đã gặp: thêm migration thì nhắc STA-37 và EXP-42 có danh sách/hash cố định phải sửa spec trước; đổi `specs/` mà không đổi `tests/`; đổi code (`app/`, `lib/`, `components/`, `worker/`) mà không đổi `specs/`. | unit |
| PFL-06 | `requiredReviews(changes)` trả về agent review bắt buộc theo bảng trong `CLAUDE.md`: code thì `security-reviewer`; `.env.example`, `supabase/`, `.github/`, `.claude/`, `scripts/preflight.mjs`, `wrangler.jsonc`, `*.config.*` và `tsconfig.json` ở gốc repo (gồm `next.config.*`), `.gitleaks.toml`, `.gitignore`, `.npmrc`, `.mcp.json`, `CLAUDE.md`, `docs/checklist-bao-mat.md` hay file mới ở gốc repo thì `secrets-and-config-auditor`; `package.json`/`package-lock.json` thì `dependency-auditor`; đụng dữ liệu của trẻ (`supabase/`, `lib/server/`, `worker/`, `app/api/`, `app/admin/`, `components/api.ts`) thì cả `security-reviewer` và `secrets-and-config-auditor`. Tên file có dấu vẫn đọc đúng. Sửa 12/2026: thêm các file cấu hình đã có sẵn và nơi đụng dữ liệu của trẻ. | unit |
| PFL-15 | `contentReviews(changes)` trả về `content-checker` khi diff đổi `content/` hay `lib/game/`, `ui-reviewer` khi đổi `components/` hay `app/` (trừ `app/api/`); `npm run preflight` in chung với agent bảo mật, và in `reviewer` trước tiên khi đổi `app/`, `lib/`, `components/`, `worker/`, `scripts/`, `supabase/` hay `content/`. | unit |
| PFL-07 | `npm run preflight` thoát mã 1 khi có lỗi, mã 0 khi chỉ có cảnh báo, in danh sách agent review bắt buộc; chỉ dùng thư viện có sẵn của Node và `git`, không đọc biến môi trường bí mật, không gọi mạng. | unit |
| PFL-08 | CI tách smoke test giao diện thành ít nhất 3 phần chạy song song (`--shard`), mỗi job có `timeout-minutes` không quá 30; job tổng tên "Build và test" chờ (`needs`) mọi job khác và chỉ xanh khi tất cả `success`. | unit |
| PFL-09 | `analyzeJobs(jobs, timeouts)` trong `scripts/ci-thoi-gian.mjs` cảnh báo khi một job dùng quá 70% `timeout-minutes` của nó và báo lỗi khi job bị hủy vì hết giờ; `parseTimeouts(ci.yml)` đọc được `timeout-minutes` theo tên job (kể cả job có `${{ matrix.* }}` trong tên). | unit |
| PFL-10 | `scripts/e2e-cuc-bo.mjs`: `pickChromium(env, exists)` ưu tiên `PW_CHROMIUM_PATH`, rồi `/opt/pw-browsers/chromium` nếu có; `isStale(buildMtime, sourceMtimes)` đúng khi chưa có `.next/BUILD_ID` hoặc có file nguồn mới hơn bản build; lệnh chạy Playwright luôn có `--trace off`. `npm run test:e2e:local` gọi script này; `npm run test:all` build rồi gọi lệnh đó. | unit |
| PFL-11 | Workflow `pr-checklist.yml` ("Kiểm trước merge") chạy trên `pull_request` khi mở, sửa mô tả, push thêm; quyền `contents: read`; lấy đủ lịch sử (`fetch-depth: 0`); đưa mô tả PR vào script qua `env` (không nội suy `${{ github.event.pull_request.body }}` trong `run:`); chạy `node scripts/preflight.mjs`; không `npm ci`; `timeout-minutes` không quá 5. | unit |
| PFL-12 | `.github/pull_request_template.md` có các mục: spec và mã tiêu chí, kết quả test, review bảo mật (ĐẠT/CHƯA ĐẠT), migration đã chạy trên Supabase trước merge, biến môi trường/Secret, ảnh xem trước, chủ dự án nói "merge". | unit |
| PFL-13 | Skill `.claude/skills/phat-hanh-pr/SKILL.md` có frontmatter `name: phat-hanh-pr` và `description`; nêu `npm run preflight`, `npm run test:e2e:local`, `npm run ci:thoi-gian`, chạy migration trước merge, review bảo mật, chỉ merge khi chủ dự án nói rõ. `CLAUDE.md` dẫn tới skill và `docs/su-co-da-gap.md`. | unit |
| PFL-14 | `docs/su-co-da-gap.md` liệt kê từng sự cố đã gặp kèm nguyên nhân gốc và công cụ/tiêu chí chặn nó (ít nhất: e2e chạm giới hạn CI, migration trước merge, cấu hình cố định, e2e cục bộ, sticker theo thiết bị). | unit |
| PFL-17 | `npm run test:e2e:local` dừng và báo lỗi khi cổng 4321 đang có máy chủ (thường là của lượt trước), không chạy test trên bản build cũ. | unit |
| PFL-18 | Khi có mô tả PR, mỗi agent bắt buộc phải có dòng gạch đầu dòng `` - `tên-agent`: ĐẠT ``, ghi chú chỉ được để trong ngoặc sau chữ ĐẠT; thiếu dòng hay ghi gì khác thì là lỗi, kể cả khi mô tả sửa trên web GitHub (xuống dòng `\r\n`) hay dòng chưa đạt viết kiểu đánh số, ô tick. `security-reviewer` được ghi `không cần: <lý do>` khi chỉ đổi chữ hay CSS, trừ khi diff đụng nơi lưu, nhận hay gửi dữ liệu của trẻ, `scripts/` hay `lib/security-headers.ts`. Check chỉ kiểm là có ghi, không chứng minh agent đã chạy. Bỏ qua chú thích HTML. PR do `dependabot[bot]` mở được miễn, người merge xem kết quả agent ở bình luận. | unit |

## Bảo mật và dữ liệu cá nhân

- Script chỉ đọc file trong repo và kết quả `git`; không đọc `.env`, `.dev.vars`, không in giá trị biến môi trường.
- Mô tả PR là dữ liệu không tin cậy: workflow truyền nó qua biến môi trường `PR_BODY`, script chỉ dùng regex để đọc,
  không chạy nó như lệnh. Workflow dùng `pull_request` (không `pull_request_target`) nên không có quyền ghi hay secret.
- `ci-thoi-gian.mjs` dùng `gh` của người chạy, chỉ đọc (`GET`) thời gian chạy; gọi `gh` bằng `execFileSync` với mảng
  tham số (không qua shell).
- Check "Kiểm trước merge" là hàng rào **nhắc việc**, không phải kiểm soát bảo mật: script chạy từ chính nhánh PR, và ai sửa được mô tả PR cũng tick được dòng. Khóa thật vẫn là test EXP-42/PLT-02/STA-37 và review. Vì vậy đổi `scripts/preflight.mjs` hay `.claude/` luôn cần `secrets-and-config-auditor` (PFL-06), và biến giả `PREFLIGHT_FAKE_CHANGES` (chỉ cho test) bị bỏ qua khi `CI=true` (PFL-07).
- `e2e-cuc-bo.mjs` chạy `next build` và `playwright` bằng `spawnSync` không qua shell.

## Câu hỏi còn mở

- Repo đã công khai nên bật được: đặt check "Build và test" và "Kiểm trước merge" là bắt buộc trong ruleset của `main`
  (các bước ở `docs/chan-deploy-khi-test-do.md`, chủ dự án bấm trên GitHub).
- Có nên bỏ e2e trên push vào `main` (đã chạy ở PR) để tiết kiệm phút CI của gói Free không.
