# Skill thiết kế giao diện và làm video cho Claude

## Mục tiêu

Chủ dự án muốn Claude có thêm bộ skill thiết kế (ui-ux-pro-max, impeccable, emil-design-eng) và skill làm video
bằng code (Remotion) khi làm việc trong repo này. Skill là file hướng dẫn trong `.claude/skills/`, lấy từ nguồn chính
thức, ghim theo commit và đã đọc trước khi đưa vào. Không thứ nào vào `package.json` của app (Cloudflare và CI
không cần).

## Nguồn (ghim ngày 19/12/2026)

| Skill | Nguồn chính thức | License |
|---|---|---|
| `ui-ux-pro-max` | github.com/nextlevelbuilder/ui-ux-pro-max-skill | MIT |
| `impeccable` | github.com/pbakaus/impeccable | Apache-2.0 |
| `emil-design-eng` | github.com/emilkowalski/skills | MIT |
| `remotion-best-practices` | github.com/remotion-dev/skills (thuộc remotion-dev/remotion) | Remotion License: miễn phí cho cá nhân và tổ chức tối đa 3 người |

Commit cụ thể ghi trong `.claude/skills/NGUON.md`.

## Ngoài phạm vi

- `taste-skill` (khoảng 122 MB ảnh mẫu, tự gắn hook Stop) và HyperFrames (gửi thống kê dùng, lệnh `usage` đọc
  thông tin đăng nhập của Claude Code, CLI tải bản mới nhất từ npm không ghim) chưa đưa vào repo; chờ chủ dự án quyết.
- Figma và Higgsfield là connector gắn tài khoản của chủ dự án, không cài trong repo.
- ffmpeg là chương trình của máy (môi trường cloud đã có sẵn), không đưa vào repo.
- Không sửa nội dung skill của bên thứ ba; cập nhật thì chép lại cả thư mục từ commit mới và sửa `NGUON.md`.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SKT-01 | `.claude/skills/NGUON.md` có một dòng cho mỗi skill ngoài (`ui-ux-pro-max`, `impeccable`, `emil-design-eng`, `remotion-best-practices`), mỗi dòng nêu repo GitHub nguồn, commit (7 đến 40 ký tự hex) và license; mỗi skill có `SKILL.md` với frontmatter `name` trùng tên thư mục và có file license (`LICENSE*` trong thư mục skill). | unit |
| SKT-02 | Mọi thư mục trong `.claude/skills/` hoặc là skill của repo (có trong danh sách skill tự viết của test) hoặc có trong `NGUON.md`; không có skill lạ chưa ghi nguồn. | unit |
| SKT-03 | Skill ngoài nhẹ: không file nào trên 2 MB, tổng mỗi skill dưới 6 MB, không có symlink, không có file thực thi nhị phân (ELF, Mach-O, PE), không có bytecode Python (`__pycache__`, `.pyc`). | unit |
| SKT-04 | `tsconfig.json` loại `.claude` khỏi kiểm kiểu (skill có file `.ts` mẫu import `remotion`, app không cài). | unit |
| SKT-05 | `package.json` không có `remotion`, `@remotion/*`, `hyperframes`, `impeccable`, `uipro-cli` trong mọi nhóm thư viện. | unit |
| SKT-06 | `.claude/settings.json` đặt `env.DO_NOT_TRACK`, `env.IMPECCABLE_NO_TELEMETRY`, `env.IMPECCABLE_NO_UPDATE_CHECK`, `env.IMPECCABLE_NO_SIGN_IN_OFFER` bằng `"1"` (tắt thống kê ẩn danh, kiểm bản mới gọi `impeccable.style` và lời mời đăng nhập; thử 19/12: chỉ khi đặt `IMPECCABLE_NO_UPDATE_CHECK` thì lệnh `context` mới không gọi ra ngoài), vẫn giữ hook cũ và không có hook của skill ngoài (`impeccable hooks on` tự ghi hook vào đây); `.gitignore` có `__pycache__/` và `.impeccable/config.local.json`. | unit |
| SKT-07 | `CLAUDE.md` có mục skill thiết kế và video: nêu bốn skill, `.claude/skills/NGUON.md`, cấm đăng nhập tài khoản impeccable hay gửi ảnh/dữ liệu thật lên dịch vụ ngoài, và cách cập nhật (chép lại theo commit mới, qua `dependency-auditor`). | unit |

## Bảo mật và dữ liệu cá nhân

- Skill là mã bên thứ ba: đã đọc `SKILL.md` và script trước khi đưa vào; ghim commit để bản cập nhật không tự vào.
- impeccable tải engine nhị phân từ GitHub Releases của chính nó lần chạy đầu, kiểm bằng sha256 ghim trong
  `scripts/engine-checksums.txt`. Thống kê ẩn danh bật mặc định nên phải tắt (SKT-06). Không đăng nhập tài khoản
  impeccable: khi đăng nhập, công cụ có thể đồng bộ thiết kế và bản chấm điểm lên máy chủ của họ.
- ui-ux-pro-max chỉ chạy Python đọc file CSV cục bộ, không gọi mạng.
- emil-design-eng và remotion-best-practices chỉ là văn bản hướng dẫn (và ví dụ code).
- Không đưa ảnh, tên hay dữ liệu thật của bé/khách vào bất kỳ dịch vụ ngoài nào qua các skill này.

## Câu hỏi còn mở

- Có cài `taste-skill`, HyperFrames vào môi trường cloud (không vào repo) không: chờ chủ dự án.
