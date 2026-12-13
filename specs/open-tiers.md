# Spec: Chơi mọi tầng mà không cần mở khóa

- **Mã tiền tố:** `OPN`
- **Trạng thái:** đã duyệt (yêu cầu của bố mẹ 12/2026)
- **File liên quan:** `lib/game/tiers.ts` (`ALL_TIERS_OPEN`, `isTierOpen`), `components/Science.tsx`, `LogicLab.tsx`,
  `CodeQuest.tsx`, `Reading.tsx`.

## Mục tiêu

Bé và bố mẹ vào chơi thử mọi tầng ngay, không phải chơi tầng thấp trước để mở khóa. Ở Science Quiz, Logic Lab, Code Quest
và STEM Reading mọi nút tầng (Easy…Expert, Tier 1…4, B1…B3) bấm được ngay từ đầu, không còn chữ "Locked" và không còn dòng
"<tầng> unlocked" sau khi chơi (vì tầng nào cũng đã mở sẵn). Math Dojo và Memory Match tự chọn tầng theo kết quả của bé, không
có tầng bị khóa nên không đổi.

## Ngoài phạm vi

- Đổi cách tính sao, cách ghi kết quả, `unlocked` trong `localStorage` hay bất kỳ dữ liệu nào: logic `bumpTiers`, `afterStation`,
  `afterPuzzle`, `afterSession`, `finish` giữ nguyên (tiến độ vẫn được ghi như cũ để sau này có thể bật lại khóa).
- Đổi đường dẫn `?tier=`/`?level=` (đã vào thẳng được mọi tầng từ trước).
- Thêm biến môi trường, API hay thư viện.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| OPN-01 | `ALL_TIERS_OPEN` là `true` và `isTierOpen(tier, unlocked)` trả `true` với mọi `tier` 1–4 và mọi `unlocked`, kể cả giá trị lạ (`NaN`, âm, không phải số). Muốn bật lại khóa sau này chỉ cần đặt `ALL_TIERS_OPEN = false` (khi đó `isTierOpen` trả `tier <= unlocked`). | unit |
| OPN-02 | Science (`/science`): với hồ sơ mới chưa chơi gì, cả 5 chủ đề × 4 nút (Easy, Medium, Hard, Expert) đều bấm được (không `disabled`), hiện "<S> star(s)" và không có chữ "Locked"; bấm "Expert" bắt đầu trạm tầng 4. | e2e |
| OPN-03 | Logic Lab (4 nút Tier 1–4), Code Quest (4 nút) và STEM Reading (5 chủ đề × 3 nút B1–B3) cũng vậy: mọi nút bấm được từ đầu, không "Locked", bấm tầng cao nhất bắt đầu chơi đúng tầng đó. | e2e |
| OPN-04 | Màn kết thúc của cả bốn game không bao giờ hiện chữ "unlocked", kể cả khi kết quả đủ điều kiện mở tầng kế theo luật cũ; sao và điểm vẫn hiện như cũ và tiến độ (`unlocked`, `stars`) vẫn được lưu vào `localStorage` như cũ. | e2e |
| OPN-05 | Hồ sơ cũ hay dữ liệu hỏng trong `localStorage` (không phải JSON, sao ngoài 0–3, `unlocked` lạ) vẫn cho mọi nút tầng bấm được và hiện sao theo dữ liệu đọc được (dữ liệu hỏng thì 0 sao); chủ đề này có sao không làm đổi trạng thái chủ đề khác. | e2e |

## Các tiêu chí cũ được sửa theo spec này

Khóa tầng và dòng "<tầng> unlocked" không còn hiện nên các tiêu chí sau đổi phần giao diện (logic dữ liệu giữ nguyên):
SCI-13, SCI-19, LGL-16, LGL-21, CQ-16, CQ-22, RDG-16, RDG-23, EXP-30, EXP-32, EXP-33, EXP-34, EXP-35, EXP-37, EXP-38.
Test của các mã đó được sửa để khẳng định nút bấm được và không có "Locked"/"unlocked".

## Bảo mật và dữ liệu cá nhân

Chỉ đổi giao diện trình duyệt; không đọc hay ghi thêm dữ liệu, không gọi mạng, không đổi `lib/server/`.

## Câu hỏi còn mở

- Nếu sau này muốn bé phải mở khóa từng tầng, đặt `ALL_TIERS_OPEN = false` rồi đưa các test về như trước commit này.
