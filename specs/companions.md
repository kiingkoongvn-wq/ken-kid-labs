# Spec: Nhân vật hỗ trợ và màn chúc mừng

- **Mã tiền tố:** `CMP`
- **Trạng thái:** đã duyệt (PR A)
- **File liên quan (dự kiến):** `lib/game/companions.ts` (bảng nhân vật, lời thoại, chọn lời), `lib/game/celebration.ts`
  (điểm, kỷ lục, lưu `localStorage`), `components/Companion.tsx` (nhân vật SVG + lời thoại), `components/Celebration.tsx`
  (màn chúc mừng + hoa giấy CSS), các component game: `components/MathDojo.tsx`, `MemoryMatch.tsx`, `Science.tsx`, `Daily.tsx`,
  `LogicLab.tsx`, `CodeQuest.tsx`, `Reading.tsx`, `app/globals.css` (hoa giấy). Tên file là gợi ý, test dựa vào `data-testid` và
  hàm đã nêu trong tiêu chí.

## Mục tiêu

Làm game thân thiện hơn cho bé: mỗi game có một nhân vật bạn đồng hành vẽ bằng SVG, nói lời cổ vũ khi bé làm đúng và động viên
nhẹ khi sai; khi xong một bộ (quiz, trạm, lượt, câu đố, đoạn văn) có màn chúc mừng chung hiện điểm, số sao và "Personal best!"
khi vượt kỷ lục của chính bé trên máy này. Đây là lớp trình bày thêm vào; không đổi cách chấm, cách ghi kết quả hay dữ liệu.

## Ngoài phạm vi

- Đổi API, cơ sở dữ liệu, migration, `lib/server/`, `worker/`, `package.json` hay `package-lock.json` (không thêm thư viện).
- Gửi thêm bất kỳ dữ liệu nào lên máy chủ (điểm, kỷ lục, nhân vật đã thấy); kỷ lục chỉ ở `localStorage`.
- Ảnh, font, âm thanh hay video ngoài; gọi dịch vụ ngoài; giọng đọc tự động (có thể có nút đọc sau, không thuộc PR này).
- Bảng xếp hạng giữa các bé, huy hiệu, cửa hàng, chọn nhân vật, đặt tên nhân vật. Tiến hóa chỉ tính trong lượt chơi đang mở, không lưu.
- Đổi công thức sao hay điều kiện mở tầng của từng game: mỗi game giữ nguyên, chỉ cung cấp `stars` đã có.
- Thay hay bỏ phần tử kết quả cũ của game (`logic-result`, `reading-result`, `science-result`, `daily-result`, `code-result`, các
  `data-testid` kết quả của math và memory). Màn chúc mừng được **thêm vào**, không thay; mọi test e2e hiện có phải tiếp tục qua
  mà không sửa.
- Cập nhật trang `/parents` (xem "Câu hỏi còn mở").

## Tiêu chí chấp nhận

### Nhân vật

Bé rất thích Pokémon nên bộ nhân vật được thay (12/2026) bằng nhân vật **riêng của Kids Lab** có tiến hóa 3 dạng. Không dùng
tên, hình hay chi tiết đặc trưng của Pokémon hay nhân vật có bản quyền khác (ví dụ không khăn quàng lưỡi, không thân gai cười
toe kiểu bóng ma tím của Pokémon); hình là SVG tự vẽ.

| Nhân vật (dạng 1 → 2 → 3) | Loài | Game |
|---|---|---|
| Aquo → Rippo → Tsunamo | kỳ giông nước, dạng 2 đeo băng đô ninja, dạng 3 có xoáy nước | math |
| Fuwa → Yurei → Phantomo | hồn ma bông, dạng 2 cầm đèn lồng, dạng 3 đội vương miện, thân có sao | memory |
| Mebu → Leafy → Sylvagon | mầm cây, dạng 2 rồng lá nhỏ, dạng 3 rồng cây có cánh lá | science, reading |
| Pip → Voltowl → Thundra | gà con tia lửa, dạng 2 cú điện, dạng 3 cú sấm có vương miện tia chớp | logic, code, daily |

Khóa nhân vật trong code (`NAMES`, `data-companion`) là tên dạng 1: `Aquo`, `Fuwa`, `Mebu`, `Pip`.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-01 | `companionFor(game)` trả đúng nhân vật theo bảng trên cho cả 7 game (`math`, `memory`, `science`, `daily`, `logic`, `code`, `reading`); game lạ hay không phải chuỗi thì trả một nhân vật mặc định hợp lệ (Pip) mà không lỗi. Bốn tên là `Aquo`, `Fuwa`, `Mebu`, `Pip`. | unit |
| CMP-02 | Mỗi nhân vật có đúng 3 biểu cảm `happy`, `thinking`, `cheer`; `<Companion>` với biểu cảm không hợp lệ dùng `happy`. Mỗi (nhân vật, biểu cảm) vẽ ra SVG khác nhau (chuỗi HTML của 12 tổ hợp đôi một khác nhau). | unit |
| CMP-03 | Nhân vật vẽ bằng `<svg>` inline trong code: có `viewBox`, không có `<image>`, `<foreignObject>`, `<script>`, `href`/`xlink:href`/`src` tới địa chỉ ngoài, không `url(http…)`; không file ảnh, font hay tài nguyên mới nào được tải khi hiện nhân vật. | unit |
| CMP-04 | Mỗi `<svg>` nhân vật hoặc có `aria-hidden="true"` (khi lời thoại đã nói đủ ý), hoặc có tên truy cập rõ ràng (`role="img"` kèm `aria-label` dạng "Aquo the water axolotl"); không bao giờ vừa ẩn vừa có nhãn mâu thuẫn. Mọi thông tin (đúng/sai, điểm, sao, kỷ lục) có mặt dưới dạng chữ, không chỉ do nhân vật hay màu truyền tải. | unit |

### Lời thoại

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-05 | Có ba danh sách cố định cho mỗi nhân vật: `start` (chào đầu màn), `correct` (cổ vũ), `wrong` (động viên nhẹ), mỗi danh sách ít nhất 4 câu tiếng Anh, mỗi câu 1–60 ký tự, không trùng trong danh sách, không khoảng trắng thừa ở hai đầu, không xuống dòng. Mọi câu đều là chữ thường, không chứa `<`, `>`, `http`, `www.`, `://`. | unit |
| CMP-06 | `pickLine(character, kind, index)` (kind là `start`, `correct` hoặc `wrong`; `index` là số nguyên, ví dụ chỉ số câu hay seed) trả một câu thuộc danh sách tương ứng; cùng ba tham số thì cùng câu (xác định, không dùng `Math.random` hay giờ); `index` âm, thập phân, NaN hay không phải số thì không lỗi và vẫn trả một câu thuộc danh sách; với `index` 0–19 có ít nhất 2 câu khác nhau xuất hiện. | unit |
| CMP-07 | Không câu nào trong mọi danh sách (và không chữ nào do `<Companion>`/`<Celebration>` tự thêm) chứa `Failed`, `Fail`, `Game over`, `Wrong`, `Incorrect`, `Loser`, `Stupid` (không phân biệt hoa thường). Danh sách `wrong` có giọng động viên (ví dụ "Nice try", "Let's look again"), không trách. | unit |
| CMP-08 | (Sửa 12/2026, SND-08: màn chúc mừng `Celebration` có tiếng `fanfare` qua `components/sound.tsx`; `Companion` vẫn im lặng.) `<Companion>` có `data-testid="companion"` bao ngoài và dòng thoại trong `data-testid="companion-line"`; dòng thoại có `aria-live="polite"` (không `assertive`) và `aria-atomic="true"`, nhưng không đặt `role="status"` (nhiều game đã có sẵn vùng `role="status"`, thêm nữa làm trùng với các test hiện có); không có `autofocus`, không tự cướp focus, không tự phát âm thanh hay gọi `speechSynthesis` khi hiện hay đổi lời. | unit |

### Xuất hiện trong game

Các hành vi dưới đây áp dụng cho cả 7 game; nhân vật đứng ở đầu màn chơi (trước khu câu hỏi trong thứ tự DOM) và không chiếm
chỗ khiến nút trả lời bị đẩy ra khỏi màn hình điện thoại 360 px quá một màn hình đầu.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-09 | Khi bé đã đăng nhập và vào màn chơi (đã chọn tầng/chủ đề, không tính màn chọn) của `/math`, `/memory`, `/science`, `/daily`, `/logic`, `/code`, `/reading` thì có đúng một `data-testid="companion"`, nhân vật đúng bảng (CMP-01; nhận biết qua `data-companion` bằng `aquo`/`fuwa`/`mebu`/`pip` hoặc tên truy cập), biểu cảm ban đầu `thinking` hay `happy`, và `companion-line` có một câu `start`. | e2e |
| CMP-10 | Khi bé trả lời đúng một câu (hay lật được một cặp ở Memory) thì `companion-line` đổi sang một câu `correct` và nhân vật có `data-expression="cheer"` hay `happy`; lời đổi theo chỉ số câu (CMP-06) nên không lặp liên tục một câu trong các câu liên tiếp khi danh sách còn câu khác. | e2e |
| CMP-11 | Khi bé trả lời sai (hay lật hai thẻ không khớp ở Memory) thì `companion-line` đổi sang một câu `wrong`, nhân vật `data-expression="thinking"`; trang không hiện chữ `Failed`, `Game over`, `Wrong` do nhân vật hay màn chúc mừng thêm vào. | e2e |
| CMP-12 | (Sửa 12/2026, xem HLP-04: ở math, science, code, reading, logic nhân vật có thêm một nút chạm "Tap <tên> for a cheer"; daily và memory giữ nguyên không có phần tử bấm được.) Nhân vật và lời thoại không làm đổi hành vi game: phần tử, văn bản, thứ tự Tab, `data-testid` và các kết quả gửi `POST /api/attempts` (số lượng và nội dung) của mỗi game giống hệt khi không có nhân vật; vùng `aria-live` có sẵn của game (ví dụ "Correct ✓", "Not quite ✗") vẫn có mặt và vẫn là nguồn thông báo chính. | e2e |

### Điểm, sao và kỷ lục

Công thức: **điểm = `correct` × 10** (`correct` là số câu/cặp/bước đúng của bộ vừa xong, số nguyên ≥ 0). Mỗi game cung cấp
`{ correct, total, stars }` với `stars` đúng như game đó đã tính (không tính lại): ví dụ Reading dùng `finish` của RDG-11.

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-13 | `scoreOf({ correct, total, stars })` trả `correct * 10`; `correct` âm, thập phân, NaN hay không phải số thì coi là 0; `correct` lớn hơn `total` thì tính theo `total` khi `total` là số nguyên ≥ 0; điểm không bao giờ vượt 10000. Ví dụ `correct` 7 thì điểm 70; `correct` 0 thì điểm 0. | unit |
| CMP-14 | Mỗi game cung cấp cho màn chúc mừng đúng một đối tượng `{ correct, total, stars }` (số nguyên; `total` ≥ 1, 0 ≤ `correct` ≤ `total`, `stars` 0–3) khi xong một bộ: math (bộ câu), memory (lượt), science (trạm 10 câu), daily (5 câu), logic (câu đố), code (lượt), reading (đoạn văn, `total` 4). `stars` bằng giá trị mà game đã hiện ở phần tử kết quả cũ. | unit |
| CMP-15 | Kỷ lục lưu ở `localStorage` khóa `kl_best_<profileId>`, đúng một bản ghi JSON `{ "<game>": <điểm> }` với `<game>` thuộc 7 game và điểm là số nguyên 0–10000; bé khác trên cùng máy có bản ghi riêng; khóa chỉ chứa mã hồ sơ, không chứa tên. `loadBest(profileId)` luôn trả đủ 7 game, mặc định 0. | unit |
| CMP-16 | Đọc kỷ lục an toàn: giá trị lưu không phải JSON, là `null`/mảng/số/chuỗi thay vì đối tượng, có game lạ, điểm không phải số nguyên, âm, vượt 10000, `NaN`, hay `localStorage` ném lỗi khi đọc hoặc ghi (chế độ riêng tư, đầy bộ nhớ) thì phần hỏng dùng mặc định 0, phần hợp lệ khác vẫn giữ, không ném lỗi, màn chúc mừng vẫn hiện. | unit |
| CMP-17 | `recordScore(profileId, game, score)` trả `{ isBest, best }`: `isBest` là true khi `score` > kỷ lục cũ của game đó (chưa có kỷ lục thì coi là 0, nên điểm đầu tiên > 0 là kỷ lục); `score` bằng hay thấp hơn thì `isBest` false và kỷ lục không đổi; kỷ lục chỉ tăng, không giảm; chỉ đổi game được chơi, không đổi game khác. Điểm 0 không bao giờ là kỷ lục. | unit |

### Màn chúc mừng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-18 | Khi xong một bộ của một trong 7 game thì có `data-testid="celebration"` chứa: nhân vật của game với biểu cảm `cheer` (có `companion` bên trong), điểm trong `data-testid="celebration-score"` (dạng "<điểm> points"), số sao (dạng "Stars: <S>", viết thế để không trùng chữ "<S> stars" mà phần tử kết quả cũ đã hiện; S = 0 thì hiện lời động viên, không "Failed"/"Game over"), và một câu `correct` làm lời chúc. Màn chỉ hiện sau khi bộ đã xong, không hiện giữa chừng. | e2e |
| CMP-19 | Phần tử kết quả cũ của game (`logic-result`, `reading-result`, `science-result`, `daily-result`, `code-result` và của math, memory) vẫn có mặt với đúng chữ và nút như trước (ví dụ RDG-23: "<C> of 4 correct", "B2 unlocked", "Next passage", "Choose topic"); màn chúc mừng nằm cùng màn, thêm vào, không thay và không che nút của phần cũ. Các test e2e hiện có chạy lại không sửa vẫn qua. | e2e |
| CMP-20 | Khi điểm vượt kỷ lục (CMP-17) thì `data-testid="celebration-best"` có mặt với chữ "Personal best!"; khi không vượt thì không có `celebration-best` trong DOM. Sau khi vượt, kỷ lục trong `localStorage` bằng điểm mới; chơi lại với điểm thấp hơn hay bằng thì không hiện "Personal best!" và kỷ lục không đổi. Chữ "Personal best!" nằm trong vùng `aria-live="polite"` (hoặc `role="status"`). | e2e |
| CMP-21 | Màn chúc mừng chỉ ghi kỷ lục một lần mỗi lần xong bộ (render lại, đổi cỡ cửa sổ hay mở lại màn không cộng hay đổi kỷ lục, không khiến "Personal best!" hiện lại cho cùng lượt); nút "Play again"/"Next" có sẵn của game vẫn bắt đầu bộ mới và ẩn màn chúc mừng cũ. | e2e |

### Hoa giấy và chuyển động

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-22 | Hoa giấy chỉ dùng CSS (và phần tử `<span>`/`<i>` trang trí, tối đa 40 mảnh), nằm trong vùng có `aria-hidden="true"` và `pointer-events: none`, không chặn bấm nút, không làm trang cuộn ngang; không dùng `canvas`, thư viện hay ảnh ngoài; chạy tối đa 4 giây rồi dừng (không lặp vô hạn). | e2e |
| CMP-23 | Khi trình duyệt đặt `prefers-reduced-motion: reduce` thì hoa giấy không hiện hoặc không chuyển động (cỡ `animation-name` là `none` hay phần tử `display: none`) và nhân vật không có hoạt ảnh lặp; màn chúc mừng vẫn hiện đủ chữ và nút. Khi không đặt, hoa giấy có chuyển động. | e2e |

### Truy cập và giao diện

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-24 | Màn chúc mừng có một heading ngắn (ví dụ "Great job!") và mọi nút trong đó (và nút thêm bởi PR này, nếu có) là `<button>` hay liên kết thật, dùng được bằng Tab, Enter, Space, có tên truy cập, cao rộng ít nhất 44 px; không bẫy focus. | e2e |
| CMP-25 | Trên khung nhìn điện thoại rộng 360 px, màn chơi có nhân vật và màn chúc mừng của cả 7 game không cuộn ngang (`scrollWidth` ≤ `clientWidth`); nhân vật có chiều cao tối đa 120 px trong màn chơi. | e2e |
| CMP-26 | Không có lỗi trợ năng mức serious/critical theo axe ở màn chơi có nhân vật, và ở màn chúc mừng (cả khi có và không có "Personal best!"), trên desktop và điện thoại; chữ của lời thoại, điểm và "Personal best!" đạt tương phản AA. | e2e |

### Bảo mật và không lộ dữ liệu

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-27 | (Sửa 12/2026, MHA-21: Daily Challenge còn cộng xu qua `GET`, `PUT /api/spelling`, chỉ gồm tiến độ Quái Vật.) Khi chơi một bộ từ đầu tới màn chúc mừng ở mỗi game, không request nào ra ngoài `/api/*` của Kids Lab và không có request mới nào so với trước PR này: số và nội dung `POST /api/attempts` không đổi; không có request nào tới host ngoài Kids Lab (font tự host của chính trang, nạp lười khi hiện chữ Nhật ở phần tử kết quả cũ, vẫn được phép; ảnh và media thì không); không có request nào chứa điểm chúc mừng, kỷ lục, tên nhân vật hay lời thoại; không có liên kết ra trang ngoài trong màn chơi và màn chúc mừng. | e2e |
| CMP-28 | Mã nguồn của `Companion`, `Celebration`, `lib/game/companions.*`, `lib/game/celebration.*` không chứa `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `document.write`; không import từ `lib/server/` (SEC-07); không dùng khóa bí mật hay `process.env` ngoài `NEXT_PUBLIC_*`. Lời thoại và SVG là dữ liệu tĩnh trong code, không lấy từ URL hay `localStorage`. | unit |
| CMP-29 | Khi `kl_best_<profileId>` bị sửa bậy (chuỗi rác, JSON sai kiểu, điểm `1e9`, `-5`, `"abc"`, khóa `__proto__`, đối tượng lồng sâu, dung lượng rất lớn) thì mở màn chúc mừng không lỗi console, trang không trắng, không cuộn ngang, `celebration-score` hiện điểm của lượt vừa xong, phần hỏng bị coi là 0 (CMP-16) và bản ghi sau khi lưu lại hợp lệ theo CMP-15; không khóa lạ nào được ghi vào `localStorage` hay vào đối tượng chung (không gây `Object.prototype` bị ô nhiễm). | unit |
| CMP-30 | (Sửa 12/2026, SAV-11: kỷ lục đồng bộ với máy chủ; thêm khóa `kl_sync_<mã hồ sơ>`.) (Sửa 12/2026, MHA-21: Daily Challenge còn ghi xu vào `kl_spelling_<mã hồ sơ>` và ví chờ `kl_coins_<mã hồ sơ>`.) (Sửa 12/2026, xem STK-11: danh sách khóa `kl_*` hợp lệ có thêm `kl_stickers_<mã hồ sơ>`.) `kl_best_<profileId>` chỉ gồm điểm số nguyên 0–10000 theo khóa game cố định; không có tên bé, mã gia đình, PIN, câu trả lời, nội dung câu hỏi hay thời gian; không có khóa `localStorage` nào khác mới ngoài `kl_best_<profileId>` (các khóa có sẵn như `kl_progress_<id>` của Math Dojo không tính); không cookie mới. | unit |
| CMP-31 | (Sửa 12/2026, xem ICO-11: `Companion` được phép có `<img>` cho icon do bố mẹ tải lên từ `/api/companion-icons`; vẫn không ảnh, font hay tệp tĩnh nào khác trong repo; `Celebration` không đổi.) `package.json` và `package-lock.json` không đổi trong commit của PR A (72ff364; kiểm đúng commit này, không so với main để các PR sau được thêm route của riêng chúng) (không thêm thư viện hoạt hình, hoa giấy hay SVG); `next.config.*`, `wrangler.jsonc`, `supabase/migrations/` và `app/api/` không đổi. Header bảo mật (HDR-xx) vẫn qua: SVG inline và CSS không cần nới CSP. | unit |

### Tiến hóa (thêm 12/2026)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| CMP-32 | `stageFor(best)` trả 1 khi chuỗi đúng dài nhất của lượt `best` < 3, 2 khi 3–4, 3 khi ≥ 5; đầu vào lạ (âm, NaN, không phải số) trả 1. `stageName(name, stage)` trả tên theo bảng nhân vật (ví dụ `stageName('Aquo', 2) = 'Rippo'`); stage lạ coi là 1, tên lạ coi là `Pip`. | unit |
| CMP-33 | `<Companion stage>` có `data-stage` 1–3 (thiếu hay lạ thì 1); 4 nhân vật × 3 dạng × 3 biểu cảm vẽ ra 36 SVG đôi một khác nhau; mọi SVG vẫn đạt CMP-03, CMP-04. | unit |
| CMP-34 | `nextBoost` trả thêm `evolved: true` (kèm `stage` mới) đúng ở câu làm chuỗi đúng dài nhất của lượt chạm 3 hoặc 5 lần đầu; chuỗi tụt rồi lên lại 3 thì không tiến hóa lại; dạng không bao giờ lùi trong một lượt. | unit |
| CMP-35 | (Sửa 12/2026, ICO-17: mỗi dạng là một nhân vật riêng nên khung ghi "<tên nhân vật mới> joins you!", không còn "evolved into".) Trong game (Science, Reading, Code Quest, Daily, Math), khi đúng 3 câu liên tiếp thì nhân vật đổi sang dạng 2 (`data-stage="2"`) và khung `data-testid="evolve"` hiện chữ "<tên nhân vật mới> joins you!" trong vùng `aria-live`; 5 câu thì dạng 3. Sai sau đó thì dạng giữ nguyên. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài, không tài nguyên ngoài (SVG inline, hoa giấy CSS,
  lời thoại tĩnh). Khóa Supabase và `SESSION_SECRET` vẫn chỉ dùng trong `lib/server/` (CMP-28).
- Dữ liệu mới: chỉ kỷ lục điểm (số nguyên 0–10000 theo game) trong `localStorage` khóa `kl_best_<profileId>` trên máy của bé;
  không gửi lên máy chủ, không vào Supabase, không có tên, không IP, không User-Agent, không email (CMP-27, CMP-30).
- Dữ liệu ghi lên Supabase không đổi: số lượng và nội dung `kid_attempts` của mỗi game giữ nguyên (CMP-12, CMP-27).
- Dữ liệu `localStorage` là đầu vào không tin cậy: parse trong `try/catch`, kiểm kiểu và khoảng giá trị, bỏ khóa lạ, hiện bằng
  React (thoát chuỗi tự động, không `dangerouslySetInnerHTML`) (CMP-16, CMP-28, CMP-29).
- Ai xem: chỉ bé trên chính máy đó; bố mẹ không thấy kỷ lục trên `/parents` (nằm ngoài phạm vi).
- Rủi ro đã chấp nhận: kỷ lục mất khi xóa dữ liệu trình duyệt; bé sửa tay `localStorage` thì tự đổi kỷ lục của mình, không ảnh
  hưởng ai khác hay dữ liệu thật.

## Quyết định đã chốt

- Math Dojo: "xong một bộ" là lúc màn `done` hiện ra (hết bộ bài của lượt học). Memory Match: lúc ghép hết cặp; `total` = số cặp của tầng, `correct` = làm tròn `total × stars / 3`. Code Quest, Logic Lab, Daily, Science, Reading: đúng lúc hiện phần tử kết quả cũ, `correct` và `total` lấy từ kết quả đó.
- Logic Lab: `correct` = 1 và `total` = 1 khi giải được, `correct` = 0 khi xem đáp án; màn chúc mừng vẫn hiện (lời Kumo không nói "solved" cho trường hợp bỏ cuộc). Math Dojo chưa có sao: `stars` = 3 khi đúng hết, 2 từ 80%, 1 từ 60%, còn lại 0; điểm = số bài đúng lần đầu × 10. Daily: màn chúc mừng chỉ hiện ngay sau khi vừa chơi xong, không hiện khi mở lại kết quả đã lưu. Math: nhân vật chỉ ở màn bài tập, không ở màn khởi động và ví dụ.
- Điểm đầu tiên > 0 khi chưa có kỷ lục thì hiện "Personal best!" (theo CMP-17).
- Kỷ lục theo game, không chia theo tầng hay chủ đề (theo CMP-15).
- `/parents` và thống kê theo ngày thuộc PR B, ngoài phạm vi PR A.
