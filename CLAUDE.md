# CLAUDE.md – Kids Lab (ken-kid-labs)

Ứng dụng rèn luyện trí não và toán 中1–中2 kiểu Nhật cho các bé trong gia đình. Next.js (App Router, TypeScript,
Tailwind) trên Cloudflare Workers qua OpenNext; dữ liệu ở một project Supabase riêng.

- `lib/game/`: logic game thuần, chạy trên trình duyệt. `components/`: giao diện. `content/`: câu hỏi và bài đọc.
- `app/api/*`, `app/admin`: route handler mỏng gọi `lib/server/`. `worker/`: bọc Next.js để giới hạn số lần đăng nhập.
- **Cloudflare tự build và deploy mỗi khi `main` có commit**, nên `main` phải luôn xanh và mọi thay đổi đi qua pull request.
- Đây là dữ liệu học của trẻ: chỉ lưu biệt danh, lớp và kết quả bài; không lưu email. IP và trình duyệt chỉ nằm trong
  nhật ký truy cập `kid_access` (`lib/server/access-log.ts`, giữ 90 ngày, chỉ `/admin` xem), code không ghi ở chỗ nào khác.

## Quy trình

**Bước 0, duyệt kế hoạch:** tính năng mới, đổi cách chơi, database, dữ liệu của bé, CI/harness hay việc cần từ 2 PR thì viết yêu
cầu, phần không làm và kế hoạch, rồi **chờ chủ dự án trả lời "duyệt"** trước khi sửa code. "Làm đi" không phải là duyệt khi chủ dự án
chưa thấy kế hoạch. Ghi lại bằng `npm run ke-hoach` (`specs/ke-hoach.md`); hook và check "Kiểm trước merge" kiểm.

Spec → test đỏ → code → test xanh → review → review bảo mật → PR. Áp dụng cho tính năng mới, đổi hành vi và sửa lỗi.
Sửa nhỏ không đổi hành vi (chính tả, CSS) bỏ được hai bước đầu.

- **Bước 1–4** phiên chính tự làm theo skill `lam-tinh-nang`: người viết code cần giữ nguyên ngữ cảnh từ spec tới test.
- **Bước 5–6** giao cho agent, vì review cần mắt nhìn độc lập với người viết. Review bảo mật là bắt buộc trước khi merge.
  `npm run preflight` in ra agent nào phải chạy theo diff:

| Diff đụng tới | Agent |
|---|---|
| Mọi thay đổi hành vi | `reviewer` |
| Code: `app/`, `lib/`, `components/`, `worker/`, `scripts/` | `security-reviewer` (bỏ được khi chỉ đổi chữ/CSS) |
| Mọi thay đổi đụng dữ liệu của trẻ, ở bất kỳ thư mục nào (luôn gồm `supabase/`, `lib/server/`, `worker/`, `app/api/`, `app/admin`) | `security-reviewer` và `secrets-and-config-auditor` |
| `.github/`, `.claude/`, `wrangler.jsonc`, `next.config.*`, biến môi trường, file cấu hình ở gốc repo, `CLAUDE.md` | `secrets-and-config-auditor` |
| `package.json`, `package-lock.json`, PR của Dependabot | `dependency-auditor` |
| Câu hỏi, đáp án, dạng toán: `content/`, `lib/game/` | `content-checker` |
| Màn hình của bé, trang admin: `components/`, `app/` | `ui-reviewer` |

Ghi kết quả ĐẠT/CHƯA ĐẠT vào mô tả PR. Vấn đề "chặn merge" thì sửa theo đúng quy trình rồi cho agent đó soát lại phần đã sửa.
Tiêu chí bảo mật: `docs/checklist-bao-mat.md`.

- **Phá thử:** chủ dự án yêu cầu, hay PR đụng đăng nhập, dữ liệu của bé hoặc thêm trò chơi thì dùng skill `pha-thu`: ba agent phá bản chạy
  trên sân tập với hồ sơ giả, không bao giờ phá trang thật.
- **Mở, theo dõi, merge PR:** skill `.claude/skills/phat-hanh-pr/SKILL.md`. Migration chạy trên Supabase **trước** khi
  merge. Chỉ merge khi mọi check xanh, review ĐẠT và chủ dự án nói rõ "merge".
- **Sau mỗi lỗi** (chủ dự án báo sai, CI đỏ, review CHƯA ĐẠT, lỗi trên trang thật): sửa xong thì rút kinh nghiệm bằng skill
  `rut-kinh-nghiem`. Đọc `docs/su-co-da-gap.md` trước khi sửa một lỗi.

## Quy tắc không được phá

- Không đưa khóa, mật khẩu, PIN, `.env`, `.dev.vars` hay dữ liệu thật của các bé vào repo, kể cả trong test
  (test dùng `FAKE_ENV` trong `tests/helpers/fake.js`).
- `SUPABASE_SECRET_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `FAMILY_CODE` chỉ đọc trong `lib/server/`
  (có `import 'server-only'`), không ở component, `content/` hay biến `NEXT_PUBLIC_*`/`PUBLIC_*`.
- Biến mới là Cloudflare Secret, ghi tên vào README. `.env.example` và `wrangler.jsonc` bị test khóa, không sửa.
- Không sửa migration đã có; thêm file số kế tiếp trong `supabase/migrations/`.
- Không skip, xóa hay nới lỏng test để CI xanh. Test sai thì sửa spec trước, rồi sửa test.
- Nội dung và dạng bài mới thêm vào **cuối** danh sách, kể cả `TEMPLATES` và `PRIORITY_TEMPLATES`
  (EXP-05/EXP-20 khóa hash phần đầu).
- Báo kết quả test đúng như output thật.

## Lệnh

```bash
npm test                    # unit test; một mã: npx vitest run -t "PRF-04"
npm run test:st             # test hệ thống, cần Docker; npm run san-tap mở sân tập để thử tay
npm run lint                # kiểm tra kiểu TypeScript
npm run dev                 # localhost:3000, không chạy worker/ (không giới hạn đăng nhập)
npm run test:e2e:local      # Playwright, tự build lại và chọn Chromium; thêm "-- tests/e2e/x.spec.js" để chạy một file
npm run test:all            # build (kèm unit test) + toàn bộ e2e, trước khi mở PR
npm run cf:build            # đúng lệnh Cloudflare chạy; sau đó npm run test:cf
npm run preview             # bản Cloudflare trên máy, cần .dev.vars
npm run ke-hoach            # ghi việc lớn đã duyệt hay việc nhỏ, trước khi sửa code
npm run preflight           # migration, cấu hình bị khóa, agent phải chạy
npm run anh -- /math        # chụp máy tính + điện thoại, đo cuộn ngang, cỡ nút, axe
npm run pr:mo-ta            # bản nháp mô tả PR từ diff
npm run pr:dang-mo          # PR đang mở, CI, việc tiếp theo (cả Dependabot)
npm run ci:thoi-gian        # thời gian job CI so với timeout
```

## Test

- `tests/unit/` kiểm logic thuần, `tests/it/` gọi route handler và `lib/server/` với `fetch` giả lập (HTH-01). `tests/e2e/` chạy trên bản build với `/api/*`
  giả lập, cả desktop và điện thoại. `tests/cf/` kiểm bản build Cloudflare.
- `tests/st/` chạy server và Postgres thật trong Docker, hồ sơ giả; GitHub chạy mỗi đêm. Đổi `supabase/` hay cách ghi dữ liệu thì
  tự chạy trước khi mở PR.
- Mỗi mã tiêu chí trong `specs/` phải có test mang mã đó, nếu không `tests/unit/spec-coverage.test.js` đỏ.

## Đọc code bằng codegraph

Khi có `.codegraph/`: `codegraph explore "<việc>"` (hoặc tool `codegraph_explore` khai báo trong `.mcp.json`) trước khi mở
nhiều file, `codegraph impact <hàm>` trước khi sửa hàm dùng chung. Graph chỉ để tìm chỗ. Không có thì dùng Grep/Read.
Cài: `npm i -g @colbymchenry/codegraph@1.6.7 && codegraph telemetry off`, rồi `codegraph init --local-only`.
Không chạy `codegraph upgrade`: đổi phiên bản phải qua `dependency-auditor`.

## Ngôn ngữ

Tiếng Việt cho chú thích code, spec, tên test và trang bố mẹ. Giao diện của bé bằng tiếng Anh kèm thuật ngữ Nhật; riêng
Quái Vật Tiếng Việt dùng tiếng Việt.
