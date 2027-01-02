# Spec: Công cụ cho việc lặp lại, bộ agent/skill gọn cho model mới

- **Mã tiền tố:** `TOL`
- **Trạng thái:** đã làm xong
- **File liên quan:** `scripts/chup-man-hinh.mjs`, `scripts/pr-mo-ta.mjs`, `scripts/pr-dang-mo.mjs`, `CLAUDE.md`,
  `.claude/agents/`, `.claude/skills/`

## Mục tiêu

Việc PR nào cũng làm tay (chụp ảnh máy tính và điện thoại, viết mô tả PR, xem PR nào đang chờ) thành một lệnh.
`CLAUDE.md` và agent/skill gọn lại: phiên chính tự viết spec, test, code; agent chỉ còn việc cần mắt nhìn độc lập
(review), vì mỗi agent phải đọc lại code từ đầu nên tốn token.

## Ngoài phạm vi

- Không tự mở, sửa hay merge PR; không tự ghi kết quả review.
- Không chụp trang admin: trang đó đọc dữ liệu thật từ máy chủ nếu máy có khóa thật.
- Không bỏ bước nào của quy trình và không nới điều kiện merge.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| TOL-01 | `parseArgs(argv)` của `chup-man-hinh.mjs` nhận một hay nhiều đường dẫn trong trang và `--out <thư mục>`; báo lỗi khi không có đường dẫn, khi đường dẫn không bắt đầu bằng đúng một dấu `/`, có `..`, `\`, khoảng trắng hay ký tự điều khiển, hoặc trỏ tới `/admin`, `/api` (kể cả viết hoa hay mã hóa `%`). | unit |
| TOL-02 | `shotName(path, device)` cho tên file chỉ gồm chữ thường, số và `-` (`/` thành `trang-chu`), kèm tên thiết bị. | unit |
| TOL-03 | Server chụp ảnh chỉ nghe ở `127.0.0.1` và nhận env đã lọc: `safeEnv(env)` chỉ giữ biến hệ thống cần để chạy, không giữ khóa nào. Biến khai trong file `.env*` của repo, dạng `TÊN=` hay `TÊN:` (Next.js tự nạp) bị đặt rỗng (`dotenvKeys(text)` lấy tên biến). Chromium cũng nhận env đã lọc. | unit |
| TOL-04 | `findProblems(...)` báo khi trang cuộn ngang, khi nút bấm nhỏ hơn 44 × 44 px, và khi axe có lỗi serious/critical; trang tốt thì trả về rỗng. | unit |
| TOL-05 | `buildBody(...)` của `pr-mo-ta.mjs` in bản nháp mô tả PR: mã tiêu chí mới thêm trong `specs/` (kể cả file chưa `git add`), agent review bắt buộc ghi "CHƯA CHẠY" (không bao giờ tự ghi ĐẠT), migration mới ở dạng chưa tick, kết quả test để trống. | unit |
| TOL-06 | `pr-dang-mo.mjs`: `bumpLevel(title)` phân loại PR Dependabot (`major`, `minor`, `patch`, `nhóm`); `ciState(checks)` trả `đỏ`, `đang chạy`, `xanh` hoặc `chưa chạy`, mỗi job chỉ tính lần chạy mới nhất (lần cũ bị hủy khi có lần mới không phải là đỏ); `advice(pr)` nói việc tiếp theo, bản major luôn cần đọc changelog, PR nháp không gợi ý merge. `cleanTitle` bỏ mọi ký tự điều khiển và ký tự ẩn (Cc, Cf, U+2028/2029). | unit |
| TOL-07 | Ba script không chạy lệnh qua shell, không nhắc tên khóa bí mật, chỉ dùng thư viện Node và thư viện test có sẵn; `pr-dang-mo.mjs` chỉ gọi GitHub bằng `GET`. `package.json` có lệnh `anh`, `pr:mo-ta`, `pr:dang-mo`. | unit |
| TOL-08 | `CLAUDE.md` dài không quá 120 dòng và 9.000 byte. `.claude/agents/` chỉ có agent review và ba agent phá thử `pha-*` (sửa 12/2026, xem `agent-pha.md`); không agent nào có `Write`, `Edit` hay `NotebookEdit`, trừ `dependency-auditor` có `Edit` để nâng bản trên nhánh riêng. | unit |
| TOL-09 | Có skill `lam-tinh-nang` cho bước 1 tới 4, nêu `specs/_template.md`, test đỏ vì đúng lý do, `FAKE_ENV`, trường hợp xấu cho tiêu chí bảo mật, `import 'server-only'`, và không sửa test cho xanh; `CLAUDE.md` dẫn tới skill. | unit |
| TOL-10 | Mọi đường dẫn repo và mọi lệnh `npm run …` nêu trong `CLAUDE.md`, agent và skill đều có thật. | unit |

## Bảo mật và dữ liệu cá nhân

- Ảnh chỉ có hồ sơ giả; request `/api/*` được giả lập, request ra ngoài bị chặn.
- `pr-dang-mo.mjs` dùng `gh` của người chạy. Tiêu đề PR là dữ liệu: chỉ in ra (đã bỏ ký tự điều khiển), không chạy.
- Đổi `.claude/` và `scripts/` vẫn qua review bảo mật như mọi thay đổi.

## Câu hỏi còn mở

- Chưa có.
