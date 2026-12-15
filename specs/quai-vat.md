# Spec: Quái Vật Tiếng Việt, game chính tả tiếng Việt

- **Mã tiền tố:** `QVT`
- **Trạng thái:** nháp (bản đầu: màn hình theo mockup, chơi trên máy)
- **File liên quan:** `content/spelling.json`, `lib/game/spelling.ts`, `components/SpellingMonsters.tsx`,
  `components/spelling/art.tsx`, `app/quai-vat/page.tsx`, `components/Home.tsx`, `app/parents/page.tsx`
- **Nguồn:** kịch bản "Quái Vật Tiếng Việt" (Claude Doc) và mockup canvas (6 màn máy tính bảng, 5 màn điện thoại 390 x 844)

## Mục tiêu

Dũng sĩ nhí cầm Bút Thần đánh 10 quái vật chính tả. Mỗi quái vật là một loại lỗi hay gặp (l/n, s/x, ch/tr, i/y, an/ang,
at/ac, d/gi/r, ưu/ươu, dấu hỏi/ngã, trùm cuối tổng hợp). Chọn chữ viết đúng thì quái mất máu, chọn sai thì dũng sĩ mất
một trái tim, Sẻ Dấu giải thích một câu ngắn và từ sai được hỏi lại sau hai câu. Giao diện bằng tiếng Việt (ngoại lệ có chủ
đích với quy ước "giao diện của bé bằng tiếng Anh", vì đây là game tiếng Việt).

## Ngoài phạm vi (làm sau)

- Ghi kết quả lên Supabase và báo cáo cho bố mẹ (từ bé hay sai): cần migration thêm `spelling` vào `kid_attempts_game_check`.
  Bản này **không gửi gì lên máy chủ**.
- Tự điều chỉnh cấp độ, đồng hồ, thưởng tốc độ, âm thanh, dạng Nghe và chọn, quái vật thưởng (mục 11 kịch bản),
  quái vật nói câu đùa khi bấm trên bản đồ, quái vật ngủ gật khi bé nghĩ lâu.
- Thêm câu hỏi qua trang admin: câu hỏi chỉ viết trong repo (`content/spelling.json`).

## Tiêu chí chấp nhận

### Nội dung

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-01 | `content/spelling.json` có đúng 10 quái vật theo thứ tự chương 1–10 với mã `nong-noc`, `sau-xu`, `tre-chanh`, `tai-tay`, `ma-lang`, `hac-hat`, `rua-ba-dau`, `huou-cuu`, `rong-hai-dau`, `phu-thuy`; mỗi con có `land`, `name`, `short`, `error`, `taunt`, `lose`, `hit`, `miss`, `tip` không rỗng. Quái 1–9 có ít nhất 6 câu `pick` và ít nhất 1 câu `find`; `phu-thuy` có ít nhất 5 câu `sentence`. | unit |
| QVT-02 | Mọi câu hỏi có `id` không trùng và `why` 1–120 ký tự. Câu `pick`: 2–3 lựa chọn khác nhau, `answer` nằm trong lựa chọn, `text` có đúng một `___`. Câu `find`: `wrong` là đúng một từ trong `text` (bỏ dấu câu), `answer` khác `wrong`. Câu `sentence`: 3 câu khác nhau, `answer` là một trong số đó. Mọi chuỗi ở dạng Unicode NFC, không chứa `http`, `://`, `<`, `>`. | unit |
| QVT-03 | Không lựa chọn nào là cặp mà cả hai cách viết đều được chấp nhận (`kĩ`/`kỹ`, `lí`/`lý`, `mĩ`/`mỹ`, `kí`/`ký`, `sĩ`/`sỹ`). | unit |

### Trận đấu (`lib/game/spelling.ts`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-04 | `newBattle(monster, seed)` cho dũng sĩ 5 tim, quái thường 5 máu, câu đầu lấy từ ngân hàng của quái đó. Cùng quái và seed thì cùng dãy câu và cùng thứ tự lựa chọn; với seed 1–40 đáp án đúng của câu đầu nằm ở hơn một vị trí. | unit |
| QVT-05 | Chọn đúng thì quái mất 1 máu và chuỗi đúng tăng 1; khi chuỗi đạt 3, 6, 9… thì tung Đòn Bút Thần: quái mất 2 máu lần đó. Máu không xuống dưới 0; máu về 0 thì trận thắng (`won`). | unit |
| QVT-06 | Khi chuỗi đúng đạt 5, 10… thì nhận Khiên Chữ (tối đa 1). Chọn sai khi có khiên thì mất khiên, không mất tim; chuỗi đúng về 0. | unit |
| QVT-07 | Chọn sai (không có khiên) thì mất 1 tim, chuỗi về 0, câu đó được ghi vào danh sách chữ vừa trượt (kèm lựa chọn sai), và câu đó được hỏi lại đúng sau 2 câu khác. | unit |
| QVT-08 | Hết tim thì trận chuyển sang nghỉ (`rest`); `rest()` hồi đủ 5 tim và giữ nguyên máu quái đã mất; số tim đã mất vẫn được tính cho số sao. | unit |
| QVT-09 | Kính Lúp dùng được 1 lần mỗi trận: bỏ một lựa chọn sai của câu `pick` hoặc `sentence`; không dùng cho câu `find`; lần thứ hai không đổi gì. Bình Tim (nếu có) hồi 1 tim, tối đa 5. | unit |
| QVT-10 | Trùm `phu-thuy` có 15 máu (3 thanh × 5). Khi máu > 10 hỏi câu `pick` của chương 1–9, ưu tiên câu bé từng trượt; khi máu 6–10 hỏi câu `find` của chương 1–9; khi máu ≤ 5 hỏi câu `sentence`. | unit |
| QVT-11 | Số sao: không mất tim được 3 sao, mất 1–2 tim được 2 sao, mất từ 3 tim được 1 sao. | unit |
| QVT-12 | `recordWin` giữ số sao cao nhất của mỗi quái, cộng xu bằng số sao × 10, thêm Thẻ Quái Vật lần thắng đầu, thêm 1 Bình Tim khi thắng 3 sao; quái thắng rồi thì mở chương sau. Chữ vừa trượt được nhớ (không trùng, tối đa 30, mới nhất trước). | unit |
| QVT-13 | Tiến độ lưu trong `localStorage` khóa `kl_spelling_<profileId>`, riêng từng bé; dữ liệu hỏng thì dùng mặc định (chưa có dũng sĩ, chỉ mở chương 1). Tên dũng sĩ được cắt khoảng trắng, tối đa 12 ký tự; màu khăn chỉ là một trong 4 màu của mockup, khác thì dùng màu đỏ. | unit |
| QVT-22 | Giá trị lưu ở `kl_spelling_<profileId>` chỉ có các khóa `hero` (`name` ≤ 12 ký tự, `scarf` trong 4 màu), `story`, `stars`, `coins`, `cards`, `potions`, `missed` (mã câu); không chứa mã hồ sơ, mã gia đình hay PIN. Tên dũng sĩ bỏ ký tự điều khiển và ký tự định dạng ẩn (ví dụ U+202E, U+200B) trước khi cắt; ô nhập tên nhắc "Đặt biệt danh, không cần tên thật". | unit |
| QVT-14 | `diffParts(đúng, sai)` tách chữ đúng thành phần giống và phần khác để tô màu, ví dụ `cũng`/`củng` → `c`, `ũ` (khác), `ng`. | unit |

### Giao diện (`/quai-vat`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| QVT-15 | Chưa đăng nhập thì `/quai-vat` báo "Hãy chọn người chơi trước." và có liên kết về `/`. Đăng nhập lần đầu thì hiện màn bắt đầu: ô "Tên dũng sĩ của bé", 4 nút chọn khăn quàng (`aria-pressed`), nút "Chơi ngay"; bấm thì qua 3 khung truyện ngắn rồi tới bản đồ. Lần sau mở thẳng bản đồ. | e2e |
| QVT-16 | Bản đồ "Vương quốc Chữ Việt" có 10 vùng theo thứ tự; vùng đã mở là nút bấm, vùng chưa mở bị khóa (`disabled`, có chữ "sương mù"); vùng đã thắng hiện số sao (có chữ cho trình đọc màn hình). Đầu bản đồ có "Trang sách N/10", số xu và nút "Sổ Bí Kíp" mở bộ thẻ quái vật. | e2e |
| QVT-17 | Màn chiến đấu có tên chương, tim của dũng sĩ và máu quái vật đọc được bằng chữ ("Tim: 5/5", "Máu Rồng Hai Đầu: 5/5"), hình dũng sĩ và quái vật, lời Sẻ Dấu. Nút đáp án cao ít nhất 48 px, chữ từ 28 px. Chọn đúng thì vùng `aria-live` báo "Chính xác!" và máu quái giảm; chọn sai thì báo "Suýt nữa thôi!", hiện chữ đúng (phần khác tô màu) và câu giải thích, tim giảm. Không màn nào có chữ "Sai rồi" hay "Thua". | e2e |
| QVT-18 | Hạ quái thì hiện "Chiến thắng!", số sao, câu của quái khi thua, Thẻ Quái Vật kèm mẹo nhớ, xu nhận được, nút "Đi tiếp" và "Chơi lại". "Đi tiếp" về bản đồ, vùng vừa thắng có sao và vùng sau được mở. | e2e |
| QVT-19 | Hết tim thì hiện "Dũng sĩ mệt rồi, nghỉ chút nhé!", liệt kê các chữ vừa trượt (chữ đúng và chữ đã chọn) kèm câu giải thích, nút "Chiến tiếp"; bấm thì quay lại trận với 5 tim và máu quái giữ nguyên. | e2e |
| QVT-20 | Sảnh có thẻ "Quái Vật Tiếng Việt" là liên kết `<a href="/quai-vat">`. Trong cả ván, trang không gọi request nào ngoài `/api/*` của Kids Lab và không gửi `POST /api/attempts`; không có liên kết ra trang ngoài; axe không báo lỗi serious/critical ở màn bắt đầu, bản đồ, chiến đấu; trên điện thoại không cuộn ngang. | e2e |
| QVT-21 | Trang `/parents` nói rõ Quái Vật Tiếng Việt chỉ lưu trên máy của bé (tên dũng sĩ, màu khăn, sao, xu, thẻ, chữ vừa trượt), không gửi lên máy chủ, xóa dữ liệu trình duyệt thì mất; mục "Giữ bao lâu và cách xóa" nói dữ liệu chỉ ở máy không bị xóa theo hồ sơ. | e2e |

## Quy ước cho test

- `/quai-vat?monster=<mã>&seed=<số nguyên dương>`: bỏ qua màn bắt đầu và bản đồ, vào thẳng trận với quái đó (dùng tên
  dũng sĩ đã lưu, chưa có thì "Dũng sĩ"). Thiếu `seed` thì ngẫu nhiên.
- Vùng câu hỏi có `data-testid="qvt-question"` và thuộc tính `data-qid` là mã câu đang hỏi; nút đáp án nằm trong
  `data-testid="qvt-options"`.
- Sau khi chọn đúng, câu tiếp tự hiện sau khoảng 1 giây; sau khi chọn sai, bấm "Câu tiếp" để đi tiếp.

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không migration, không route handler mới, không gọi dịch vụ ngoài.
- Không gửi gì lên máy chủ (QVT-20). Tên dũng sĩ do bé nhập chỉ nằm trong `localStorage` của máy, cắt còn 12 ký tự và
  chỉ hiện ra bằng React (tự thoát ký tự), không dùng `dangerouslySetInnerHTML`.
- Hình nhân vật là SVG viết trong JSX, không tải ảnh hay phông ngoài.
- `localStorage` không chứa mã hồ sơ trong giá trị, chỉ trong tên khóa (giống các game khác).

## Câu hỏi còn mở

- Mục 13 kịch bản: khi hết tim là "đánh lại từ đầu?". Bản này làm theo mục 5: nghỉ, ôn chữ vừa trượt, rồi chiến tiếp với
  máu quái giữ nguyên. Đổi được nếu chị muốn.
- Đồng hồ từ cấp 3 và quái vật thưởng: chưa làm.
