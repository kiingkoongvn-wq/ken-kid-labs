# Nguồn của skill bên thứ ba

Các skill dưới đây chép nguyên từ nguồn chính thức, ghim theo commit, đã đọc `SKILL.md` và script trước khi đưa vào
(19/12/2026). Không sửa nội dung skill; cập nhật thì chép lại cả thư mục từ commit mới, sửa bảng này và cho
`dependency-auditor` soát. Đặc tả: `specs/skills-thiet-ke.md`.

| Skill | Nguồn | Thư mục gốc | Commit | License | Ghi chú rủi ro |
|---|---|---|---|---|---|
| `ui-ux-pro-max` | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill | `.claude/skills/ui-ux-pro-max` | 8e8e3f93225267bf1e3fc11809c111a8e289f943 | MIT | Python đọc CSV cục bộ, không gọi mạng. ~4 MB dữ liệu. |
| `impeccable` | https://github.com/pbakaus/impeccable | `.claude/skills/impeccable` (bản 4.13.16) | 46fe6de8d5e75961bf8c950f2b6126ca9044c7a6 | Apache-2.0 | Lần chạy đầu tải engine nhị phân (0.1.51) từ GitHub Releases của repo, kiểm sha256 trong `scripts/engine-checksums.txt`. Thống kê ẩn danh bật mặc định: tắt bằng `IMPECCABLE_NO_TELEMETRY`/`DO_NOT_TRACK`, kiểm bản mới (gọi `impeccable.style`) tắt bằng `IMPECCABLE_NO_UPDATE_CHECK`, trong `.claude/settings.json`. Lệnh `context` in chỉ dẫn bảo agent chèn câu quảng cáo `/impeccable doctor` vào cuối trả lời và bật hook: bỏ qua, không bật hook khi chưa hỏi chủ dự án. Engine đã có sẵn trong `~/.impeccable/bin` thì chạy khi đúng số phiên bản, không kiểm lại sha256 (chấp nhận trên máy dev). Không đăng nhập tài khoản impeccable (đồng bộ thiết kế lên máy chủ của họ). |
| `emil-design-eng` | https://github.com/emilkowalski/skills | `skills/emil-design-eng` | 82d613b20ae1ef6e8c1951232d8f8edabf784f95 | MIT | Chỉ là văn bản. |
| `remotion-best-practices` | https://github.com/remotion-dev/skills | `skills/remotion-best-practices` (bản 4.0.550) | 5aa7ec5dea3e3f8dcb97345393b05a4f43648e1a | Remotion License | Văn bản và ví dụ code. Remotion miễn phí cho cá nhân và tổ chức tối đa 3 người (`LICENSE.md`). Dự án video làm ở thư mục/repo riêng, không cài `remotion` vào app. |
