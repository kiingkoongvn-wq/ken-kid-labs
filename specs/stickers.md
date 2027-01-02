# Spec: Rương bí mật và Sổ sticker

- **Mã tiền tố:** `STK`
- **Trạng thái:** nháp
- **File liên quan:** `lib/game/stickers.ts` (danh mục, bốc thăm, sưu tầm; hàm thuần), `components/Chest.tsx`, `components/StickerBook.tsx`,
  `app/stickers/page.tsx`, `components/Companion.tsx` (tách `CompanionArt`), `components/Home.tsx`, bốn game
  (`Science`, `LogicLab`, `CodeQuest`, `Reading`), `app/globals.css`. Dựa trên [companions.md](companions.md) (tên và dạng tiến hóa) và [boost.md](boost.md) (câu khó).

## Mục tiêu

Bé trả lời đúng một câu khó thì được mở một rương bí mật: ba rương hiện ra, bé tự chạm chọn một, mở ra một sticker nhân vật
(thường hoặc hiếm). Sticker gom vào Sổ sticker để bé có động lực chơi tiếp. Nhận trùng thì tăng số đếm.

## Ngoài phạm vi

- ~~Lưu sticker trên máy chủ~~ (Sửa 12/2026: sticker được lưu cả trên Supabase, xem STK-15..17).
- Đổi sticker, mua bán, bảng xếp hạng, điểm thưởng, thời gian chờ; rương cho Memory Match và Logic Lab theo chuỗi đúng.
- Tệp âm thanh hay hình tải thêm: tiếng mở rương tạo bằng Web Audio, hình sticker là SVG nhân vật sẵn có.
- Thưởng giờ chơi Nintendo Switch và thẻ trợ giúp (làm ở PR khác).

## Quy ước

- Mười hai sticker: bốn nhân vật Kids Lab (Aquo, Fuwa, Mebu, Pip) × ba dạng tiến hóa. Mã `<Tên>-<dạng>` (ví dụ `Aquo-2`), tên hiện là tên dạng
  (`Aquo`, `Rippo`, `Tsunamo`, …) theo `STAGE_NAMES`. Dạng 1 và 2 là **thường** (8 sticker), dạng 3 là **hiếm** (4 sticker).
- Câu khó để được rương: Science, Logic Lab, Code Quest từ tầng 3; STEM Reading từ B2 (B2–B3). Math Dojo, Memory Match, Daily Challenge không có rương.

## Tiêu chí chấp nhận

### Logic (`lib/game/stickers.ts`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STK-01 | `CATALOG` có đúng 12 sticker, thứ tự theo `NAMES` rồi dạng 1–3, mỗi sticker `{ id, name, character, stage, rarity }` với `id` = `<Tên>-<dạng>`, `name` = `stageName(Tên, dạng)`, `rarity` là `rare` nếu dạng 3, ngược lại `common`. `isSticker(id)` chỉ đúng với 12 mã đó. | unit |
| STK-02 | `isChestHard(game, level)`: `science`, `logic`, `code` đúng khi `level` là số nguyên ≥ 3; `reading` đúng khi ≥ 2; `math`, `memory`, `daily`, game lạ, `level` không phải số nguyên (chữ, NaN, 2.5, null) thì sai. | unit |
| STK-03 | `rollSticker(rand)` (hàm thuần): `rand()` < `RARE_CHANCE` (0,2) thì chọn sticker hiếm, ngược lại chọn sticker thường; lần gọi `rand` thứ hai chọn đều trong nhóm đó (`floor(r × số sticker trong nhóm)`). Giá trị `rand` ngoài [0, 1) hoặc NaN được coi như 0. Cùng chuỗi `rand` thì cùng kết quả. Với `rand` ngẫu nhiên thật 10000 lần, tỉ lệ hiếm nằm trong 0,15–0,25 và mọi sticker đều xuất hiện. | unit |
| STK-04 | Sưu tầm lưu ở `localStorage` khóa `kl_stickers_<mã hồ sơ>`, JSON `{ "<mã sticker>": số lần }`. `loadStickers(storage, profileId)` chỉ giữ mã sticker có thật với số đếm nguyên 1–999, thiếu hoặc hỏng thì `{}`, không ném lỗi. `addSticker(collection, id)` trả bản mới (không sửa bản cũ) với số đếm +1 (tối đa 999) và `isNew` đúng khi trước đó chưa có; mã lạ thì không đổi. `saveStickers` ghi đúng khóa của hồ sơ đó; `localStorage` lỗi thì bỏ qua. Hai hồ sơ có bộ sưu tập riêng. | unit |

### Rương trong game

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STK-05 | Sau khi bé trả lời **đúng** một câu khó (STK-02), dưới phần phản hồi hiện khối `data-testid="chest"` có lời mời "Pick a chest!" và đúng ba nút "Chest 1", "Chest 2", "Chest 3" (cao rộng ít nhất 56 px). Chưa trả lời, trả lời sai, hay câu không khó thì không có khối này. Bé chạm một rương thì rương đó mở: hiện sticker (`data-testid="sticker-reveal"`) với hình nhân vật, tên, loại ("Common" hoặc "Rare ✨") và "New sticker!" nếu mới, hoặc "×N" (N là số đếm sau khi cộng) nếu trùng; ba nút bị khóa; không mở lần hai. Sticker được ghi vào `localStorage` đúng một lần cho mỗi rương. Sang câu kế thì khối biến mất và câu mới có rương mới nếu đủ điều kiện. Rương không chặn nút "Next"/"Check": bé bỏ qua rương cũng được. | e2e |
| STK-06 | (Sửa 12/2026, SND-11: tiếng rương phát qua `components/sound.tsx` nên nút Mute tắt được.) Khi rương mở có tiếng "ting" ngắn tạo bằng Web Audio (không tệp âm thanh, không request mạng); thiếu Web Audio hay bị chặn thì im lặng, không lỗi. Hiệu ứng lắc rương và bật sticker là CSS, tắt khi người dùng chọn giảm chuyển động. Hình trang trí `aria-hidden`; chữ kết quả nằm trong vùng `role="status"`. | unit (nguồn), e2e |
| STK-07 | Rương xuất hiện đúng ở bốn game: Science tầng 3–4, Logic Lab tầng 3–4 (khi giải đúng câu đố), Code Quest tầng 3–4, STEM Reading B2–B3 (mỗi câu đọc hiểu trả lời đúng); không xuất hiện ở tầng thấp hơn. | e2e |

### Sổ sticker

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STK-08 | `/stickers`: chưa đăng nhập thì hiện "Please choose your player first." kèm liên kết về `/`. Đã đăng nhập thì hiện tiêu đề "Sticker book", chữ "<N> of 12 collected", và đúng 12 ô (`data-testid="sticker-slot"`) theo thứ tự `CATALOG`. Ô đã có: hình nhân vật đúng dạng, tên, loại, và "×<số đếm>" khi số đếm > 1. Ô chưa có: hình xám "?" với tên truy cập "Not collected yet", không lộ tên sticker. Có liên kết về `/`. Sổ chỉ đọc `localStorage` của hồ sơ đang đăng nhập (không hiện sticker của bé khác), chỉ gọi `/api/*` sẵn có (`/api/me`, `/api/companion-icons`). | e2e |
| STK-09 | Trang chủ có thẻ "Sticker book" liên kết tới `/stickers`. | e2e |
| STK-10 | Trên điện thoại rộng 360 px, màn rương và Sổ sticker không cuộn ngang; ô và nút chạm được cao rộng ít nhất 44 px; axe không có lỗi serious/critical ở màn rương (trước và sau khi mở) và ở Sổ sticker. | e2e |
| STK-11 | (Sửa 12/2026, LVL-01: thêm migration 0019.) (Sửa 12/2026, AUD-05: thêm migration 0018.) (Sửa 12/2026, ICO-13: thêm migration 0016.) (Sửa 12/2026, GGL-24: thêm migration 0015.) (Sửa 12/2026, MAP-11: thêm migration 0013.) (Sửa 12/2026, BTL-28: thêm migration 0012.) (Sửa 12/2026, SAV-01: migration cuối là 0011; thêm khóa `kl_sync_`, `kl_hyakumasu_`.) (Sửa 12/2026, MHA-11: migration cuối là 0010.) Quyền riêng tư: chỉ thêm khóa `kl_stickers_<mã hồ sơ>` trong `localStorage` (không tên bé, không PIN); không API, cookie, biến môi trường hay thư viện mới; không request ra ngoài. (Sửa CMP-30: danh sách khóa `kl_*` hợp lệ có thêm `stickers`.) | unit, e2e |

## Sửa 12/2026: rương theo chuỗi đúng và sticker lưu trên Supabase

### Lỗi và nguyên nhân gốc

Bé báo "làm đúng liên tục nhưng không thấy nhận được sticker". Xem kết quả đã ghi thì đúng là vậy: bé làm đúng hơn 20 câu liền ở
các mức Easy, Medium, Daily và Math Dojo rồi mới sang Expert. Suốt chuỗi đó, game bật "3 in a row!", "5 in a row!",
"10 in a row!" (BST) nhưng **không có rương nào**, vì rương chỉ dành cho câu khó (STK-02: tầng 3–4, Reading B2–B3) và Math Dojo,
Daily, Quái Vật Tiếng Việt không bao giờ có rương. Chuỗi đúng không được thưởng sticker. Ngoài ra sticker chỉ nằm trong
`localStorage` của một trình duyệt: chơi trên máy khác hay xóa dữ liệu trình duyệt thì Sổ sticker trống.

### Tiêu chí

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STK-12 | `isStreakChest(streak)` đúng khi `streak` là số nguyên ≥ 5 và chia hết cho 5 (5, 10, 15 …); sai với 0–4, 6–9, số âm, số lẻ thập phân, chữ, NaN. `earnsChest(game, level, streak)` đúng khi `isChestHard(game, level)` hoặc (`game` thuộc `STREAK_CHEST_GAMES` = `science`, `reading`, `code`, `math`, `daily`, `spelling` và `isStreakChest(streak)`). | unit |
| STK-13 | Science, STEM Reading, Code Quest, Math Dojo, Daily Challenge: sau câu trả lời **đúng** làm chuỗi đúng liên tiếp đạt 5, 10, 15 … thì hiện khối rương (STK-05) ở **mọi tầng**, kể cả Easy. Câu thứ 4 đúng liền thì chưa có (trừ khi câu khó). Ví dụ e2e: Science Easy đúng 5 câu liền thì câu thứ 5 có rương, câu 1–4 không. Mỗi game truyền chuỗi đúng của `useBoost` vào `earnsChest` (kiểm nguồn). | e2e, unit (nguồn) |
| STK-14 | Khối rương nằm ngay trên nút "Next"/"Câu tiếp" (sau phần phản hồi), để bé thấy rương ngay khi trả lời. Trên điện thoại 390 × 844, sau câu đúng có rương ở Science thì khối rương nằm trọn trong màn hình. | e2e |
| STK-15 | Migration `0009_stickers_spelling.sql` tạo bảng `kid_stickers (profile_id uuid → kid_profiles on delete cascade, sticker text check 12 mã, count smallint 1–999, updated_at)`, khóa chính `(profile_id, sticker)`; bật RLS, không policy, thu hồi quyền của `anon`, `authenticated`, chỉ `service_role` đọc ghi. Xóa hồ sơ thì sticker của bé bị xóa theo. | unit |
| STK-16 | (Sửa 12/2026, SLP-01: body có thêm `id` tùy chọn, khác cookie → 409.) `GET /api/stickers` trả `{ stickers: { "<mã>": số } }` của bé trong cookie đã ký. `POST /api/stickers` nhận đúng một trong hai: `{ "add": "<mã>" }` (cộng 1, tối đa 999) hoặc `{ "merge": { "<mã>": số 1–999 } }` (tối đa 12 mục; mỗi mã lấy số lớn hơn giữa máy chủ và máy bé), trả bộ sưu tập sau khi ghi. Không cookie → 401; khác nguồn (`Sec-Fetch-Site: cross-site` hoặc `Origin` lạ) → 403; body sai, mã lạ, số sai, khóa thừa → 400 và không gọi Supabase; Supabase lỗi → 502 thông báo chung. Mã hồ sơ chỉ lấy từ cookie, không bao giờ từ body. | unit |
| STK-17 | (Sửa 12/2026, SLP-01: body luôn kèm `id` của bé đang chơi; SLP-05: mạng lỗi thì ghi thêm vào `kl_sticker_wait_<mã hồ sơ>`, Sổ sticker cộng bù.) Mở rương: sticker vẫn ghi vào `localStorage` ngay (STK-04) rồi gửi `POST /api/stickers { add }`; mạng lỗi thì vẫn giữ ở máy. Sổ sticker gọi `GET /api/stickers`, gộp với `localStorage` (mỗi mã lấy số lớn hơn), lưu lại vào `localStorage` và hiện bản gộp; nếu máy bé có mã/số lớn hơn máy chủ thì gửi `POST /api/stickers { merge }`. Máy mới chưa có gì thì Sổ sticker vẫn hiện sticker đã lưu trên máy chủ. | e2e |

Sửa STK-05/STK-07: "câu không khó thì không có khối này" và "không xuất hiện ở tầng thấp hơn" giờ chỉ đúng khi chuỗi đúng chưa đạt mốc 5, 10, … (STK-13).
Ghi chú STK-16: `add` đọc rồi ghi (không nguyên tử); hai lần mở rương cùng lúc có thể mất một lượt cộng trên máy chủ, Sổ sticker tự bù bằng `merge` từ máy bé (STK-17).
Sửa STK-11: có thêm `/api/stickers` (chỉ sticker, không tên bé, không PIN). Sửa STK-08: Sổ sticker gọi thêm `/api/stickers`.

### Bảo mật

- Route mới `app/api/stickers` gọi `lib/server/stickers.ts` (`import 'server-only'`); đọc cookie bằng `readKid`, chặn khác nguồn bằng
  `isCrossSite`, kiểm body bằng zod `.strict()`, chỉ ghi `profile_id` lấy từ cookie. Không biến môi trường mới.
- Bảng mới bật RLS, không policy, `anon`/`authenticated` không có quyền (kiểm trong `data-protection.test.js`).
