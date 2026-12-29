# Chặn deploy khi test đỏ

Cloudflare Workers Builds tự build và deploy mỗi khi `main` có commit mới. Có 3 lớp để code chưa qua test không lên trang thật.

## Lớp 1: Cloudflare tự chạy test khi build (bật khi cấu hình đúng build command)

Worker `ken-kid-labs` dùng build command `npm run cf:build`. Lệnh này là
`vitest run && opennextjs-cloudflare build && wrangler deploy --dry-run`: nếu một unit test đỏ, build dừng với lỗi và
**Cloudflare không deploy**, trang cũ vẫn chạy bình thường.
Xem lại ở Cloudflare > Workers & Pages > ken-kid-labs > Deployments (hoặc Builds): lần build lỗi hiện "Failed", log có tên test đỏ.

Kiểm tra build command vẫn là `npm run cf:build`: Cloudflare > ken-kid-labs > Settings > Build > Build configuration.
Nếu ai đó đổi thành `npx opennextjs-cloudflare build` thì lớp này mất tác dụng.

Lớp này chỉ chạy unit test (Vitest). Smoke test giao diện (Playwright) cần trình duyệt nên chỉ chạy ở GitHub Actions.

## Lớp 2: GitHub Actions chạy toàn bộ test trên mỗi pull request (đã bật)

File `.github/workflows/ci.yml` chạy kiểm tra kiểu TypeScript, unit test, build Next.js, Playwright, rồi build cho Cloudflare (kiểm worker < 3 MiB) trên mỗi PR và mỗi commit vào `main`.
Trên trang PR, mục "Build và test" phải có dấu ✓ xanh trước khi bấm Merge.

## Lớp 3: Ruleset cho `main`, chỉ cho merge khi CI xanh (chủ dự án bật trên GitHub)

Repo đã công khai từ 23/12/2026 nên bật được miễn phí. Claude không có quyền đổi cài đặt repo, nên bước này làm tay:

1. Vào <https://github.com/kiingkoongvn-wq/ken-kid-labs/settings/rules>, bấm **New ruleset > New branch ruleset**.
2. Ruleset Name: `Khóa main`. Enforcement status: **Active**. Để trống Bypass list, để chính bạn cũng không merge được khi CI đỏ.
3. Target branches: **Add target > Include default branch**.
4. Giữ tick **Restrict deletions** và **Block force pushes**.
5. Tick **Require a pull request before merging**, Required approvals để `0` (làm một mình thì không ai duyệt thay được).
6. Tick **Require status checks to pass**, bấm **Add checks**, thêm `Build và test`, `Kiểm trước merge`,
   `Lỗ hổng thư viện (npm audit)` và `Quét khóa lộ (gitleaks)`. Không cần tick "Require branches to be up to date": CI chạy
   trên bản đã gộp thử với `main`, bắt cập nhật lại nhánh chỉ làm các PR của Dependabot phải chờ nhau.
7. Bấm **Create**.

Khi chưa bật: không push thẳng vào `main` và chỉ bấm Merge khi PR có dấu ✓ xanh. Lớp 1 vẫn chặn deploy khi unit test đỏ.

## Tùy chọn mạnh hơn: deploy từ GitHub Actions

Có thể tắt tự động deploy của Cloudflare (Worker > Settings > Build > tắt kết nối Git hoặc branch control)
và cho GitHub Actions deploy bằng `npx opennextjs-cloudflare deploy` sau khi **toàn bộ** test (cả Playwright) xanh.
Cách này cần tạo Cloudflare API token và lưu vào GitHub Secrets; báo mình nếu muốn làm.
