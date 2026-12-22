# Spec: Hiệu ứng động viên sau câu khó (Power-up)

- **Mã tiền tố:** `BST`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/boost.ts` (logic thuần), `components/Boost.tsx` (hiệu ứng + hook `useBoost`),
  `app/globals.css` (hoạt ảnh), `components/Science.tsx`, `Reading.tsx`, `CodeQuest.tsx`, `Daily.tsx`, `MathDojo.tsx`.

## Mục tiêu

Bé có thêm động lực ngay sau mỗi câu: làm đúng câu khó thì có màn "Power up!" nổi bật, làm lại đúng sau khi sai thì được
khen "Comeback!", đúng liên tiếp thì có chuỗi lửa (streak) tăng dần và mốc 3, 5, 10 câu được chúc mừng. Chỉ là lớp trình bày:
không đổi cách chấm, không đổi dữ liệu gửi lên máy chủ.

## Ngoài phạm vi

- Đổi API, `lib/server/`, `worker/`, Supabase, `package.json` (không thêm thư viện), ảnh hay âm thanh ngoài.
- Lưu chuỗi đúng lên máy chủ hay `localStorage`: chuỗi chỉ tính trong một lượt chơi đang mở.
- Logic Lab và Memory Match (không có dạng câu hỏi lần lượt): chưa làm ở bản này.
- Tiến hóa nhân vật: xem `specs/companions.md` CMP-32..35.

## Tiêu chí chấp nhận

### Logic thuần (`lib/game/boost.ts`)

`nextBoost(state, { ok, hard })` trả `{ state, boost }`; `state = { streak, missed, best }` bắt đầu bằng `initialBoost()`
(`{ streak: 0, missed: false, best: 0 }`, `best` là chuỗi đúng dài nhất của lượt, dùng cho tiến hóa CMP-32..35);
`boost` là `null` hoặc `{ kind, title, line, streak, stage, evolved? }`.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| BST-01 | Khi trả lời sai thì `streak` về 0, `missed` thành `true`, `best` giữ nguyên và `boost` là `null`. | unit |
| BST-02 | Khi trả lời đúng câu khó (`hard: true`) thì `boost.kind = 'hard'`, `title` là `"Power up!"`, `streak` tăng 1. Câu khó luôn được ưu tiên hơn comeback và mốc chuỗi. | unit |
| BST-03 | Khi trả lời đúng (không khó) ngay sau một câu sai thì `boost.kind = 'comeback'`, `title` là `"Comeback!"`; sau đó `missed` về `false`. | unit |
| BST-04 | Khi trả lời đúng (không khó, không comeback) và `streak` mới là 3, 5, 10 hoặc bội của 5 lớn hơn 10 thì `boost.kind = 'streak'`, `title` là `"<n> in a row!"`; các số khác thì `boost` là `null`. | unit |
| BST-05 | `line` là câu cổ vũ tiếng Anh lấy từ bảng tĩnh theo `kind`, chọn xác định theo `streak` (cùng đầu vào thì cùng câu, không ngẫu nhiên); mọi câu dài 1–60 ký tự, không rỗng. | unit |
| BST-06 | Đầu vào lạ (`ok` không phải boolean, `state` hỏng, `streak` âm hay không phải số) không làm ném lỗi: `ok` khác `true` coi như sai, `state` hỏng coi như `initialBoost()`. | unit |
| BST-07 | `isHard(game, level)`: science, code ⇒ tầng ≥ 3; reading ⇒ cấp ≥ 2 (B2, B3); math ⇒ tầng 3; daily và game khác ⇒ `false`. | unit |
| BST-08 | `lib/game/boost.ts` không import từ `lib/server/`, không nhắc biến môi trường, không dùng `Math.random`, `Date`, `eval`. | unit |

### Giao diện

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| BST-09 | Khi bé trả lời đúng câu ở tầng khó (ví dụ Science tầng 3) thì hiện khung `data-testid="boost"` có chữ "Power up!" và câu cổ vũ, nằm trong vùng `aria-live="polite"`; trả lời sai thì không hiện khung này. | e2e |
| BST-10 | Khi bé sai một câu rồi đúng câu kế tiếp (tầng dễ) thì hiện "Comeback!". | e2e |
| BST-11 | Khi đúng liên tiếp từ 2 câu thì hiện chip `data-testid="streak"` ghi `"<n> streak"`; sai thì chip biến mất. | e2e |
| BST-12 | Hiệu ứng có hoạt ảnh bật ra một lần (không lặp vô hạn), hình trang trí là `aria-hidden`; khi `prefers-reduced-motion: reduce` thì không có hoạt ảnh nhưng chữ vẫn hiện. Không có lỗi trợ năng nghiêm trọng (axe) trên màn có hiệu ứng. | e2e |
| BST-13 | Science, Reading, Code Quest, Daily Challenge và Math Dojo đều có hiệu ứng; các `data-testid` và test e2e cũ của từng game vẫn qua mà không sửa. | e2e |
| BST-14 | Trên màn hình rộng từ 360 tới 576 px, ở cả game có lề hẹp nhất (Code Quest), khung động viên không làm trang cuộn ngang ở bất kỳ thời điểm nào của hoạt ảnh, không chỉ khi đã dừng. Lỗi đã gặp: khung bật lố rộng hơn màn hình trong chốc lát nên trang rung ngang, RDG-26 lúc đỏ lúc xanh trên CI. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không đọc hay ghi dữ liệu nào mới; không gọi mạng; chuỗi đúng chỉ nằm trong bộ nhớ của trang.
- Chữ hiện ra là chuỗi tĩnh trong code, render bằng React (không `dangerouslySetInnerHTML`).

## Câu hỏi còn mở

- Khi có nhân vật mới, hiệu ứng có thể dùng hình nhân vật "tiến hóa" theo chuỗi đúng.
