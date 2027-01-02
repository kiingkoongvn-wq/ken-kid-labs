# Spec: Ba agent phá thử trên sân tập

- **Mã tiền tố:** `APT`
- **File liên quan:** `.claude/agents/pha-bao-mat.md`, `.claude/agents/pha-tro-choi.md`, `.claude/agents/pha-du-lieu.md`,
  `.claude/skills/pha-thu/SKILL.md`, `.claude/hooks/san-tap.mjs`, `scripts/san-tap.mjs`, `scripts/preflight.mjs`

## Mục tiêu

Agent review đọc code. Ba agent này làm việc khác: tìm cách phá bản đang chạy, để lỗi lộ ra trước khi bé gặp. Lỗi nào tìm được cũng
đi trọn vòng: tái hiện, test đỏ, sửa, ghi bài học, cho phá lại.

- `pha-bao-mat`: vào nhà khác, dò mã và PIN, giả cookie, gửi song song, vượt trần.
- `pha-tro-choi`: chơi như bé nghịch: bấm loạn, bấm đúp, tải lại giữa chừng, mất mạng, màn nhỏ, chữ dài.
- `pha-du-lieu`: làm mất hay sai kết quả của bé: hai máy cùng lúc, đứt mạng lúc lưu, qua nửa đêm, dữ liệu cũ hay hỏng.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| APT-01 | Ba agent chỉ có công cụ `Read, Grep, Glob, Bash`, nói rõ chỉ phá sân tập, không sửa code, không đưa lỗi lên GitHub; mỗi lỗi báo về phải có cách chạy lại và kết quả thật | unit |
| APT-02 | Trong ba agent này, hook chặn: công cụ ngoài bốn công cụ trên, địa chỉ ngoài máy này, tên miền thật của Kids Lab và Supabase, file khóa (`.env*`, `.dev.vars`), tên biến và file giữ khóa của phiên (`env`, `/proc/*/environ`, `~/.netrc`), ghi hay xóa file ngoài `/tmp`, cài thư viện, lệnh `git` có ghi, `gh`, `wrangler`, `supabase`, `ssh`, `docker` ngoài container sân tập. Lệnh ghép (`;`, `&&`, `|`, `sh -c`) được xét từng lệnh. File script nêu trong lệnh cũng bị đọc và kiểm như vậy | unit |
| APT-03 | Lệnh đánh vào sân tập, đọc code và chạy script sạch ở `/tmp` thì không bị chặn; phiên chính và agent khác không bị hook này động tới | unit |
| APT-04 | Hook hỏng hay nhận dữ liệu lạ trong lúc agent phá thử chạy thì chặn, không cho qua | unit |
| APT-05 | `npm run san-tap -- <tên>` ghi địa chỉ vào `.san-tap/<tên>.json` (không để trong `test-results/` vì Playwright xóa thư mục đó mỗi lần chạy), để mỗi agent có sân riêng và không khóa hồ sơ của nhau | unit |
| APT-06 | `npm run preflight` nhắc chạy agent phá thử khi diff đụng đăng nhập, dữ liệu của bé hay thêm trang trò chơi; chỉ nhắc, không chặn merge | unit |
| APT-07 | Skill `pha-thu` nêu đủ vòng: tối đa 2 lượt, chỉ tính lỗi chạy lại được, test đỏ trước khi sửa, đổi cách chơi thì hỏi chủ dự án trước | unit |

## Giới hạn

- Hook là hàng rào chống nhầm, không phải nhà tù: nó đọc chữ trong lệnh nên lệnh cố tình viết vòng vẫn qua được. Sân
  tập không có khóa thật, nhưng shell của agent vẫn thừa hưởng biến môi trường của phiên chính, nên script cố ý đọc `process.env` vẫn thấy.
  Vì vậy chỉ chạy ba agent này trong môi trường không có khóa của trang thật.
- Sân tập không chạy `worker/`, nên giới hạn theo IP không có ở đó. Agent không báo "dò được nhiều lần" chỉ vì thiếu lớp này.
- Agent tốn thời gian và chi phí, nên chỉ chạy khi chủ dự án yêu cầu hoặc theo APT-06, không chạy trong CI.
