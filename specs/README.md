# Specs: viết đặc tả trước, rồi mới code

Quy trình của repo là **SDD + TDD** (xem `CLAUDE.md`):

```
1. Spec      viết hoặc sửa file trong specs/ (tiêu chí có mã, ví dụ PRF-03)
2. Test đỏ   viết test cho từng tiêu chí, chạy và thấy test THẤT BẠI vì đúng lý do
3. Code      sửa code ít nhất có thể để test qua
4. Test xanh npm run test:all, tất cả phải PASS
5. Review    đối chiếu spec, test, code
6. Bảo mật   review theo OWASP Top 10 (docs/checklist-bao-mat.md); mở pull request; CI xanh mới được merge
```

## Danh sách spec

| File | Tính năng | Mã tiêu chí |
|---|---|---|
| [agent-pha.md](agent-pha.md) | Ba agent phá thử trên sân tập, hook giữ chúng trong máy này | `APT-xx` |
| [sua-loi-pha-thu.md](sua-loi-pha-thu.md) | Các lỗi agent phá thử tìm ra: ghi nhầm bé, mất chuỗi ngày, mất sticker, bấm đúp | `SLP-xx` |
| [profiles.md](profiles.md) | Hồ sơ từng bé, mã gia đình, PIN, phiên, trang admin | `PRF-xx` |
| [math-dojo.md](math-dojo.md) | Game toán 中1: sinh đề, chấm từng bước, chẩn đoán lỗi, khởi động 百ます | `MTH-xx` |
| [memory-match.md](memory-match.md) | Memory Match: lật thẻ rèn trí nhớ, từ vựng khoa học tiếng Anh | `MEM-xx` |
| [science-quiz.md](science-quiz.md) | Science Quiz: trạm 10 câu khoa học tiếng Anh, mở tầng, 50:50 | `SCI-xx` |
| [logic-lab.md](logic-lab.md) | Logic Lab: câu đố lưới suy luận tiếng Anh sinh tự động, đáp án duy nhất | `LGL-xx` |
| [code-quest.md](code-quest.md) | Code Quest: dự đoán robot đi đâu, lặp và điều kiện, sinh tự động | `CQ-xx` |
| [robot-kho-bau.md](robot-kho-bau.md) | Code Quest mới: bé tự ghép lệnh đưa robot tới kho báu, 32 màn, 3 sao | `RBT-xx` |
| [tham-tu.md](tham-tu.md) | Logic Lab mới: thám tử tìm thẻ manh mối, đánh dấu bảng, chỉ ra người làm, 32 vụ, 3 sao | `DET-xx` |
| [daily-challenge.md](daily-challenge.md) | Daily Challenge: 5 câu mỗi ngày, chuỗi ngày, dãy số | `DLY-xx` |
| [reading.md](reading.md) | STEM Reading: đoạn văn khoa học B1/B2, 4 câu đọc hiểu và suy luận | `RDG-xx` |
| [boost.md](boost.md) | Hiệu ứng động viên sau câu khó: Power up!, Comeback!, chuỗi đúng liên tiếp | `BST-xx` |
| [companions.md](companions.md) | Nhân vật hỗ trợ (Aquo, Fuwa, Mebu, Pip, có tiến hóa) và màn chúc mừng chung, kỷ lục trên máy | `CMP-xx` |
| [companion-icons.md](companion-icons.md) | Bố mẹ tải icon nhân vật ở /admin thay hình mặc định: kiểm tra và làm sạch ảnh, đặt tên tự do, API, hiển thị trong game | `ICO-xx` |
| [stickers.md](stickers.md) | Rương bí mật sau câu khó và Sổ sticker sưu tầm (12 sticker nhân vật, thường và hiếm) | `STK-xx` |
| [progress.md](progress.md) | Ghi kết quả vào Supabase, lịch ôn ngắt quãng | `PRG-xx` |
| [progress-stats.md](progress-stats.md) | Điểm số và thống kê tiến bộ theo ngày: `/api/stats`, trang My Progress, biểu đồ cho bố mẹ ở `/admin` | `STA-xx` |
| [admin-skills.md](admin-skills.md) | Giao diện admin dễ dùng hơn và biểu đồ kỹ năng đa giác (Toán, Trí nhớ, Khoa học, Suy luận, Lập trình, Đọc hiểu) của từng bé | `SKL-xx` |
| [sqrt.md](sqrt.md) | Math Dojo: bài tập căn bậc hai 平方根 (ba mẫu mới, ba tầng) | `SQR-xx` |
| [math-chu2.md](math-chu2.md) | Math Dojo: hai dạng 中2 đầu tiên, 式の値 với x, y và 一次関数 | `CHU-xx` |
| [math-order.md](math-order.md) | Math Dojo: khởi động một lần mỗi ngày, bài mới lên trước, câu dễ trước rồi xen câu khó | `MDO-xx` |
| [helps.md](helps.md) | Chạm nhân vật nghe cổ vũ và thẻ gợi ý (tối đa 3 lần mỗi buổi) trong game | `HLP-xx` |
| [skip.md](skip.md) | Thẻ Skip: bỏ qua một câu khó mỗi buổi chơi (Science, Code Quest, Math Dojo) | `SKP-xx` |
| [more-sets.md](more-sets.md) | Thêm bộ đề mới phong phú hơn cho Science và Reading | `SET-xx` |
| [expert-tier.md](expert-tier.md) | Tầng Expert (達人) cho Science Quiz, Logic Lab, Code Quest; cấp B3 cho STEM Reading; migration `0007` nới `tier` lên 1–4 | `EXP-xx` |
| [open-tiers.md](open-tiers.md) | Chơi mọi tầng không cần mở khóa (Science, Logic, Code, Reading) | `OPN-xx` |
| [quai-vat.md](quai-vat.md) | Quái Vật Tiếng Việt: game chính tả tiếng Việt, dũng sĩ đánh 10 quái vật lỗi chính tả (chơi trên máy) | `QVT-xx` |
| [battle.md](battle.md) | Brain Battle: đối kháng 1–1 với máy bằng câu hỏi Toán, Khoa học, Tiếng Anh, Tiếng Việt, trả lời nhanh đòn càng mạnh | `BTL-xx` |
| [level.md](level.md) | Lớp 1–9 và level riêng từng trò do bố mẹ chọn; Math Dojo thêm bài lớp 1–6 | `LVL-xx` |
| [ban-do.md](ban-do.md) | Brain Battle, bản đồ phiêu lưu: 55 chặng từ 小4 tới 中2, chấm sao, câu hỏi 小4–小6 | `MAP-xx` |
| [mua-2.md](mua-2.md) | Mùa 2, đợt 1: tự lên xuống tầng, tầng 5, số âm và căn tầng 2–4, chính tả mùa 2, Câu Trùm | `MHA-xx` |
| [hub.md](hub.md) | Sảnh, trang bố mẹ | `HUB-xx` |
| [giao-dien.md](giao-dien.md) | Bố cục điện thoại dọc, xoay ngang và máy tính cho mọi game | `GDN-xx` |
| [data-protection.md](data-protection.md) | Không lộ khóa bí mật và dữ liệu của trẻ | `SEC-xx` |
| [platform.md](platform.md) | Next.js trên Cloudflare Workers, build và CI | `PLT-xx` |
| [security-pipeline.md](security-pipeline.md) | Review bảo mật bắt buộc: agent, checklist, CI bảo mật | `SCP-xx` |
| [dang-nhap-google.md](dang-nhap-google.md) | Đăng nhập Gmail, mỗi email quản lý các con của nhà mình ở `/bo-me` | `GGL-xx` |
| [luu-db.md](luu-db.md) | Lưu mọi tiến độ và lịch sử vào cơ sở dữ liệu, đồng bộ giữa các máy, trang lịch sử | `SAV-xx` |
| [nhat-ky-truy-cap.md](nhat-ky-truy-cap.md) | Nhật ký truy cập: IP và trình duyệt của từng bé, giữ 90 ngày, chỉ `/admin` xem | `AUD-xx` |
| [security-headers.md](security-headers.md) | Header bảo mật | `HDR-xx` |
| [preflight.md](preflight.md) | Kiểm trước khi mở PR/merge: migration, cấu hình cố định, review bắt buộc, e2e tách phần, e2e cục bộ | `PFL-xx` |
| [ke-hoach.md](ke-hoach.md) | Duyệt yêu cầu và kế hoạch trước khi làm việc lớn: lệnh, hook, check trên CI | `KHD-xx` |
| [test-he-thong.md](test-he-thong.md) | Bốn mức test UT/IT/ST/E2E, sân tập có cơ sở dữ liệu thật, workflow chạy đêm và chọn test | `HTH-xx` |
| [pha-thu.md](pha-thu.md) | Bấm ngẫu nhiên và chữ dài nhất ở mọi trang | `PHA-xx` |
| [api.md](api.md) | Sổ khai báo API: ai được gọi, giới hạn, gửi cùng lúc; cách đọc khóa | `API-xx` |
| [bai-hoc.md](bai-hoc.md) | Rút kinh nghiệm sau mỗi lỗi: bài học, agent, skill, hook | `BHC-xx` |
| [cong-cu.md](cong-cu.md) | Công cụ cho việc lặp lại (chụp ảnh, mô tả PR, PR đang mở), CLAUDE.md và bộ agent/skill gọn | `TOL-xx` |
| [agents.md](agents.md) | Agent đúng với Kids Lab, content-checker, ui-reviewer, codegraph | `AGT-xx` |
| [am-thanh.md](am-thanh.md) | Hiệu ứng âm thanh cho mọi game, nhiều nhất ở Brain Battle, nút Mute dùng chung | `SND-xx` |
| [duel.md](duel.md) | Đấu 2 người trong Brain Battle, bảng xếp hạng | `DAU-xx` |

## Quy ước

- Mỗi tính năng một file theo mẫu [`_template.md`](_template.md); mỗi tiêu chí có **mã duy nhất**, dạng *Khi … thì …*.
- Không xóa hay đánh lại số mã cũ; tiêu chí bỏ đi ghi `(đã bỏ)`.
- Mỗi mã có **ít nhất một test** mang mã đó trong tên (`tests/unit/spec-coverage.test.js` kiểm tự động).
- Cột *Kiểm bằng*: `unit` (Vitest), `e2e` (Playwright), `thủ công` (chỉ khi không tự động được, nêu lý do).
- Đổi hành vi thì sửa spec trước, trong cùng pull request với test và code.

## Dữ liệu trong test

Chỉ dùng dữ liệu giả: `sb_secret_fake`, `https://fake-project.supabase.co`, `test-password-123`,
`SESSION_SECRET` giả dài 32 ký tự, mã gia đình `fake-family-code`. Test không gọi Supabase thật.
