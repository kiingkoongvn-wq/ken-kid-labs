# Spec: Memory Match, lật thẻ rèn trí nhớ và từ vựng khoa học tiếng Anh

- **Mã tiền tố:** `MEM`
- **Trạng thái:** nháp (giai đoạn 2)
- **File liên quan:** `content/memory.json`, `lib/game/memory.ts`, `components/MemoryMatch.tsx`, `app/memory/page.tsx`

## Mục tiêu

Rèn trí nhớ làm việc và sự tập trung bằng trò lật thẻ tìm cặp: mỗi cặp gồm một thẻ hình (emoji) và một thẻ chữ
(từ khoa học tiếng Anh, hoặc câu đố ở tầng 3). Ghép đúng thì hiện một điều thú vị ngắn và có thể đọc to từ đó.
Độ khó tự tăng giảm theo số lượt bé dùng.

## Ngoài phạm vi

- Lịch ôn ngắt quãng cho Memory Match: kết quả được ghi nhưng không tạo dòng `kid_reviews` (xem `progress.md`, PRG-11).
- Gọi dịch vụ đọc chữ, dịch hay ảnh bên ngoài; tải ảnh hay âm thanh: hình là emoji, giọng đọc là `speechSynthesis` của trình duyệt.
- Lưu tầng Memory Match lên máy chủ: tầng chỉ nằm trong `localStorage` của máy.
- Chế độ hai người chơi, bảng xếp hạng, hẹn giờ đếm ngược.
- Science Quiz, Daily Challenge, huy hiệu (giai đoạn 3).
- Nội dung do phụ huynh hay bé tự nhập: nội dung chỉ được viết trong repo.

## Tiêu chí chấp nhận

### Nội dung

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MEM-01 | `content/memory.json` có đúng 5 chủ đề `planets`, `animals`, `body`, `weather`, `plants`; mỗi chủ đề có ít nhất 10 cặp; mỗi cặp có `id` khớp `^[a-z0-9_]{1,30}$` và không trùng trong cả file, `word` tiếng Anh 1–30 ký tự (chữ cái, khoảng trắng, `-`), `emoji` không rỗng tối đa 8 ký tự, `fact` 1–90 ký tự, `clue` 1–60 ký tự. | unit |
| MEM-02 | Không chuỗi nào trong `content/memory.json` chứa liên kết hay mã: `http`, `www.`, `://`, `<`, `>`; `clue` của một cặp không chứa chính `word` của cặp đó (không phân biệt hoa thường). | unit |

### Chia thẻ

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MEM-03 | (Sửa 12/2026, MHA-19: `animals` luôn là lưới 4×4 với bộ khái niệm.) `deal(theme, tier, seed)` trả lưới 3×4 (6 cặp) ở tầng 1, 4×4 (8 cặp) ở tầng 2, 4×5 (10 cặp) ở tầng 3; các cặp khác nhau, lấy từ đúng chủ đề; mỗi cặp có đúng một thẻ hình và một thẻ chữ mang cùng mã cặp. | unit |
| MEM-04 | Cùng `theme`, `tier`, `seed` thì `deal` trả cùng bố cục (so sánh sâu bằng nhau); với seed 1–50 ở tầng 2 có ít nhất 40 thứ tự thẻ khác nhau. | unit |
| MEM-05 | (Sửa 12/2026, MHA-19: `animals` dùng bộ khái niệm.) Ở tầng 1 và 2, thẻ chữ hiện `word`; ở tầng 3, thẻ chữ hiện `clue` thay cho `word`. Thẻ hình luôn hiện `emoji`. | unit |

### Luật lật thẻ và tính sao

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MEM-06 | Khi đang có 2 thẻ ngửa chưa ghép thì lật thêm thẻ bị bỏ qua (trạng thái và số lượt không đổi) cho tới khi 2 thẻ đó được úp lại; lật thẻ đang ngửa hoặc thẻ đã ghép cũng bị bỏ qua. | unit |
| MEM-07 | Khi lật thẻ thứ hai thì số lượt tăng 1 (một lượt = 2 lần lật); hai thẻ cùng mã cặp (một hình, một chữ) thì cả hai thành "đã ghép" và ngửa luôn; khác mã cặp thì sau khi úp lại cả hai trở về úp. | unit |
| MEM-08 | Khi mọi cặp đã ghép thì ván kết thúc và trả `{ turns, time_ms, stars }`: `turns ≤ số cặp + 2` → 3 sao, `turns ≤ 2 × số cặp` → 2 sao, còn lại 1 sao (ví dụ 6 cặp: 8 lượt → 3, 9 và 12 lượt → 2, 13 lượt → 1). Trước khi kết thúc thì không có kết quả. | unit |
| MEM-09 | Đổi tầng theo chủ đề: ván 3 sao thì tầng tăng 1 (tối đa 3); hai ván 1 sao liền nhau thì tầng giảm 1 (tối thiểu 1); ván 2 hoặc 3 sao ngắt chuỗi 1 sao. | unit |
| MEM-10 | Tầng và chuỗi 1 sao lưu trong `localStorage` theo hồ sơ bé và theo chủ đề (đổi tầng chủ đề này không đổi chủ đề khác, bé khác trên cùng máy có tầng riêng); giá trị lưu hỏng hoặc ngoài 1–3 thì dùng tầng 1. Không gửi tầng lên máy chủ ngoài trường `tier` của kết quả (MEM-15). | unit |

### Giao diện, âm thanh, trợ năng

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MEM-11 | Khi chưa đăng nhập, `/memory` báo "Please choose your player first." và có liên kết về `/`; khi đã đăng nhập, `/memory` hiện 5 chủ đề kèm tầng hiện tại của mỗi chủ đề, chọn một chủ đề thì bắt đầu ván. | e2e |
| MEM-12 | Mỗi thẻ là `<button>`: thẻ úp có tên truy cập "Card N, hidden" (N từ 1); thẻ chữ ngửa có tên là chữ đang hiện (`word`, hoặc `clue` ở tầng 3); thẻ hình ngửa có tên "Picture: <word>"; thẻ đã ghép có `aria-disabled="true"`. Lật được bằng Tab rồi Enter hoặc Space. | e2e |
| MEM-13 | Khi ghép đúng một cặp thì `fact` của cặp hiện trong vùng `aria-live`; khi ván kết thúc thì hiện số lượt và số sao. | e2e |
| MEM-14 | Khi trình duyệt có `speechSynthesis` và chưa tắt tiếng thì lật thẻ chữ lên sẽ đọc chữ đang hiện (`word` ở tầng 1, 2; `clue` ở tầng 3) và ghép đúng một cặp sẽ đọc `fact`, đều với `lang` `en-US`; mặc định có tiếng; nút tắt tiếng có `aria-pressed` và khi bật thì không đọc gì; khi trình duyệt không có `speechSynthesis` thì game vẫn chơi được, không lỗi trên console và không có request nào để đọc chữ. | e2e |
| MEM-15 | Khi ván kết thúc thì tạo đúng một kết quả: `game` `memory`, `skill` `memory.<theme>`, `template` `memory.pairs`, `tier` của ván, `params` `{ pairs, turns, stars }`, `answer` là số lượt dạng chuỗi (ví dụ `"9"`), `correct` = `stars ≥ 2`, `error_code` null, `step` null, `time_ms` của ván (tối đa 3600000). Kết quả hợp lệ theo PRG-02. | unit |
| MEM-16 | (Sửa 12/2026, SAV-12: body có thêm `id` ở ngoài cùng, chỉ để máy chủ từ chối khi trình duyệt đã đổi sang bé khác; từng kết quả vẫn không chứa mã hồ sơ.) Trên `/memory`, kết quả ván được gửi qua hàng đợi hiện có tới `POST /api/attempts`; body chỉ có các trường của MEM-15, không chứa mã hồ sơ, `word`, `clue`, `fact` hay chữ nào khác ngoài số lượt. | e2e |
| MEM-17 | Trang `/memory` không gọi request nào ngoài `/api/*` của Kids Lab và không có liên kết ra trang ngoài; không có lỗi trợ năng mức serious/critical theo axe (màn chọn chủ đề và khi đang chơi), trên cả desktop và điện thoại. | e2e |
| MEM-18 | Trên khung nhìn điện thoại, lưới 4×5 của tầng 3 nằm vừa chiều ngang (không cuộn ngang) và mỗi thẻ cao rộng ít nhất 44 px. | e2e |

## Bảo mật và dữ liệu cá nhân

- Không khóa bí mật mới, không biến môi trường mới, không gọi dịch vụ ngoài. Nội dung thẻ là dữ liệu tĩnh trong repo;
  đọc chữ dùng `speechSynthesis` có sẵn của trình duyệt (MEM-14, MEM-17).
- Dữ liệu ghi lên Supabase: một dòng `kid_attempts` mỗi ván, chỉ gồm chủ đề, tầng, số cặp, số lượt, số sao, thời gian,
  đúng/sai; mã hồ sơ lấy từ cookie phía máy chủ (PRG-01). Không có chữ tự do do bé nhập: `answer` chỉ là số lượt (MEM-16).
- Không IP, không User-Agent, không email (PRG-04). Kết quả bị xóa cùng hồ sơ (`on delete cascade`, PRG-10).
- `localStorage` chỉ giữ tầng và chuỗi 1 sao theo hồ sơ và chủ đề, không có tên bé.
- Đường đi khóa không đổi: chỉ `lib/server/` dùng `SUPABASE_SECRET_KEY`, `SESSION_SECRET`.

## Câu hỏi còn mở

Đã quyết (giai đoạn 2):

- ~~Trạng thái tắt tiếng không lưu qua các lần mở trang~~ (Sửa 12/2026: máy nhớ, dùng chung mọi game, xem SND-11); mặc định có tiếng.
- Đọc to chữ khi lật thẻ chữ lên (`word` ở tầng 1, 2; `clue` ở tầng 3) và đọc `fact` khi ghép đúng (MEM-14).
- Thẻ hình ở tầng 3 giữ tên truy cập "Picture: <word>".
- Không hiện đồng hồ chạy trong ván; thời gian chỉ báo ở cuối.

## Quy ước cho test

- `/memory?theme=<theme>&tier=<1-3>&seed=<số nguyên dương>` bỏ qua màn chọn chủ đề và chia ván `deal(theme, tier, seed)`;
  `tier` chỉ áp cho ván đó, không ghi đè tầng đã lưu; thiếu `seed` thì ngẫu nhiên. Giống `/math?skill=…&seed=…`.
- Lưới thẻ có `data-testid="memory-grid"`; hai thẻ ngửa khác cặp tự úp lại sau tối đa 2 giây; nút tắt tiếng tên "Mute";
  kết thúc ván hiện "<N> turns" và "<S> stars".
- Tầng lưu ở khóa `localStorage` `kl_memory_<profileId>`, giá trị JSON `{ <theme>: { tier, ones } }`.
- `content/memory.json`: khóa cấp trên là 5 chủ đề, mỗi chủ đề là mảng `{ id, word, emoji, fact, clue }`.
- API của `lib/game/memory.ts`: xem chú thích đầu `tests/unit/memory-game.test.js`.
