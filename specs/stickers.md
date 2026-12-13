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

- Lưu sticker trên máy chủ hay đồng bộ giữa các thiết bị: sticker lưu theo hồ sơ của bé **trên trình duyệt đang dùng** (như tiến độ tầng, `localStorage`).
- Đổi sticker, mua bán, bảng xếp hạng, điểm thưởng, thời gian chờ; rương cho Math Dojo, Memory Match, Daily Challenge.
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
| STK-06 | Khi rương mở có tiếng "ting" ngắn tạo bằng Web Audio (không tệp âm thanh, không request mạng); thiếu Web Audio hay bị chặn thì im lặng, không lỗi. Hiệu ứng lắc rương và bật sticker là CSS, tắt khi người dùng chọn giảm chuyển động. Hình trang trí `aria-hidden`; chữ kết quả nằm trong vùng `role="status"`. | unit (nguồn), e2e |
| STK-07 | Rương xuất hiện đúng ở bốn game: Science tầng 3–4, Logic Lab tầng 3–4 (khi giải đúng câu đố), Code Quest tầng 3–4, STEM Reading B2–B3 (mỗi câu đọc hiểu trả lời đúng); không xuất hiện ở tầng thấp hơn. | e2e |

### Sổ sticker

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| STK-08 | `/stickers`: chưa đăng nhập thì hiện "Please choose your player first." kèm liên kết về `/`. Đã đăng nhập thì hiện tiêu đề "Sticker book", chữ "<N> of 12 collected", và đúng 12 ô (`data-testid="sticker-slot"`) theo thứ tự `CATALOG`. Ô đã có: hình nhân vật đúng dạng, tên, loại, và "×<số đếm>" khi số đếm > 1. Ô chưa có: hình xám "?" với tên truy cập "Not collected yet", không lộ tên sticker. Có liên kết về `/`. Sổ chỉ đọc `localStorage` của hồ sơ đang đăng nhập (không hiện sticker của bé khác), chỉ gọi `/api/*` sẵn có (`/api/me`, `/api/companion-icons`). | e2e |
| STK-09 | Trang chủ có thẻ "Sticker book" liên kết tới `/stickers`. | e2e |
| STK-10 | Trên điện thoại rộng 360 px, màn rương và Sổ sticker không cuộn ngang; ô và nút chạm được cao rộng ít nhất 44 px; axe không có lỗi serious/critical ở màn rương (trước và sau khi mở) và ở Sổ sticker. | e2e |
| STK-11 | Quyền riêng tư: chỉ thêm khóa `kl_stickers_<mã hồ sơ>` trong `localStorage` (không tên bé, không PIN); không API, cookie, biến môi trường hay thư viện mới; không request ra ngoài. (Sửa CMP-30: danh sách khóa `kl_*` hợp lệ có thêm `stickers`.) | unit, e2e |
