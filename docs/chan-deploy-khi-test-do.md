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

## Lớp 3: Branch protection, chỉ cho merge khi CI xanh (cần bạn quyết định)

Repo đang **riêng tư** trên gói GitHub Free. GitHub chỉ cho bật branch protection hay ruleset trên repo riêng tư
khi có **GitHub Pro** (khoảng 4 USD/tháng). Mình đã thử bật bằng API và GitHub trả lời:
"Upgrade to GitHub Pro or make this repository public to enable this feature."

Nếu nâng cấp lên Pro (khuyên dùng hơn là chuyển repo sang công khai):

1. Vào <https://github.com/kiingkoongvn-wq/ken-kid-labs/settings/branches>.
2. Bấm **Add classic branch protection rule** (hoặc Settings > Rules > Rulesets > New branch ruleset).
3. Branch name pattern: `main`.
4. Tick **Require a pull request before merging**.
5. Tick **Require status checks to pass before merging**, rồi tick **Require branches to be up to date before merging**.
   Ô tìm kiếm: gõ `Build và test` và chọn nó (check này chỉ hiện sau khi CI đã chạy ít nhất một lần).
6. Tick **Do not allow bypassing the above settings** để chính bạn cũng không merge được khi CI đỏ.
7. Bấm **Create** / **Save changes**.

Khi chưa có Pro: quy ước là không push thẳng vào `main` và chỉ bấm Merge khi PR có dấu ✓ xanh. Lớp 1 vẫn chặn deploy
khi unit test đỏ.

## Tùy chọn mạnh hơn: deploy từ GitHub Actions

Có thể tắt tự động deploy của Cloudflare (Worker > Settings > Build > tắt kết nối Git hoặc branch control)
và cho GitHub Actions deploy bằng `npx opennextjs-cloudflare deploy` sau khi **toàn bộ** test (cả Playwright) xanh.
Cách này cần tạo Cloudflare API token và lưu vào GitHub Secrets; báo mình nếu muốn làm.
