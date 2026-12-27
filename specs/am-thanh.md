# Spec: Âm thanh trong các game

- **Mã tiền tố:** `SND`
- **Trạng thái:** đã làm xong
- **File liên quan:** `lib/game/sound.ts` (công thức tiếng), `lib/game/music.ts` (nhạc nền), `components/sound.tsx` (phát tiếng, nút Mute), `components/Battle.tsx`,
  `components/Duel.tsx`, `components/Boost.tsx`, `components/Celebration.tsx`, `components/Chest.tsx` và từng game

## Mục tiêu

Mỗi việc bé làm có tiếng đáp lại, để chơi vui và thấy rõ đúng hay sai. Brain Battle được làm kỹ nhất: mỗi nguyên tố một tiếng đòn,
tuyệt chiêu, khiên đỡ, trúng đòn, K.O., thắng, thua, và tiếng báo khi quái vật sắp đánh hay sắp hết giờ. Nhạc nền nhỏ hơn hẳn các
tiếng đó: dồn dập trong trận, êm lúc bé đang nghĩ.

## Ngoài phạm vi

- Giọng đọc mới, tệp âm thanh, thư viện âm thanh (CMP-31).
- Tiếng ở sảnh, trang bố mẹ, trang tiến độ và lịch sử; tiếng cho từng phím số.
- Luật chơi, điểm và dữ liệu gửi lên máy chủ: không đổi.

## Tiêu chí chấp nhận

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| SND-01 | Mọi tiếng tạo bằng Web Audio từ bảng `SOUNDS`: dài tối đa 2 giây, tần số 20–12000 Hz, độ to mỗi lớp không quá 1; không hai tiếng nào giống nhau; không tệp âm thanh, không request mạng. | unit, e2e |
| SND-02 | Trong Brain Battle, bảy nguyên tố (`steel`, `fire`, `wind`, `earth`, `thunder`, `ice`, `seal`) có bảy tiếng đòn riêng. | unit |
| SND-03 | Tiếng đòn khớp hình: vung lúc 0,2 giây, trúng lúc 0,38 giây; bị đánh thì thêm tiếng `hurt`; tuyệt chiêu có `charge` ngay từ đầu rồi `boom` ở nhịp kết liễu (0,96 giây bản 3D, 0,5 giây bản 2D); đỡ được thì `block` trước, đòn phản công lùi 0,3 giây (3D) hay 0,6 giây (2D); hạ gục thì có `ko` sau nhịp trúng cuối. | unit |
| SND-04 | Trình duyệt không có Web Audio, chặn hay báo lỗi thì im lặng, game vẫn chơi được. Chưa ai chạm vào trang thì không tạo `AudioContext`. Tiếng phải chờ mở khóa quá 0,3 giây thì bỏ, không dồn lại kêu sau. | unit |
| SND-05 | Trong Brain Battle: đếm 3-2-1 có ba tiếng `count` rồi `go`; đòn nào của bé cũng có tiếng nguyên tố, kể cả từ đòn thứ hai (BH-16); trả lời sai có `hurt`; hết trận có `win`, `lose` hoặc `draw`. | unit (bảng kết quả), e2e |
| SND-06 | Trong Brain Battle: quái vật tụ lực có `windup`; ba giây cuối mỗi giây một `tick`; bé trả lời xong thì không tiếng nào trong hai tiếng này kêu thêm. | e2e |
| SND-07 | Đấu 2 người có cùng bộ tiếng: đếm ngược, đòn đánh đúng một lần cho mỗi câu dù trang hỏi máy chủ nhiều lần, kết quả trận (thắng, thua, hòa). Phòng đóng giữa chừng thì về sảnh, không kêu lại đòn cũ. | e2e |
| SND-08 | Science, Math, Reading, Daily, câu thưởng của Code Quest: trả lời đúng có `correct`, sai có `wrong`, đạt mốc động viên có `streak`, nhân vật mới có `levelup`; mỗi câu chỉ một tiếng. Câu boss của Daily đúng thì kêu `streak` cho oai hơn. Màn chúc mừng có `fanfare`. | e2e |
| SND-09 | Memory: lật thẻ, ghép đúng, ghép sai có ba tiếng khác nhau. Code Quest: robot đi, quay, trượt, nhặt đá quý, đụng tường có tiếng, tới rương có `fanfare`, chưa tới có `wrong`. Logic Lab: tìm được thẻ, đánh dấu, chỉ đúng, chỉ nhầm có tiếng. Quái Vật Tiếng Việt: đúng, sai, khiên đỡ, thắng có tiếng. | e2e |
| SND-10 | Mọi màn của các game trên có nút "Mute" ("Tắt tiếng" ở trận Quái Vật Tiếng Việt), cao rộng ít nhất 44 px, có `aria-pressed`, trang không cuộn ngang ở 360 px. Mặc định có tiếng. | e2e |
| SND-11 | Bật Mute thì tắt mọi tiếng, cả tiếng đang kêu, giọng đọc và nhạc nền; máy nhớ lựa chọn đó cho mọi game và lần mở sau (khóa `kl_sound`, chỉ có giá trị `off`; bật tiếng lại thì xóa khóa). | unit, e2e |
| SND-12 | Có bốn bản nhạc tự viết trong `lib/game/music.ts`: `battle`, `boss` (cùng giai điệu, nhanh hơn), `map`, `calm`. Mỗi vòng dài ít nhất 12 giây, lặp không hụt nhịp; mỗi nốt to không quá 0,12 (nhỏ hơn tiếng đúng, sai); không tệp nhạc, không request. | unit |
| SND-13 | Nhạc theo màn: trận Brain Battle và đấu 2 người `battle`, boss nổi giận `boss`; chọn chiến binh, bản đồ, trang bị, phòng chờ, kết quả và trận Quái Vật `map`; các game khác `calm`. Trận ngã ngũ thì nhạc dừng cho tiếng K.O., thắng, thua; màn kết quả đấu 2 người cũng không nhạc. Reading không có nhạc để bé tập trung đọc. | e2e |
| SND-14 | Nhạc chỉ bắt đầu sau khi bé chạm vào trang; im khi bật Mute, khi chuyển sang thẻ khác hay khi trang đang đọc to; rời màn thì dừng, không bao giờ có hai bản cùng lúc. | unit, e2e |

## Bảo mật và dữ liệu cá nhân

Chỉ thêm khóa `kl_sound` trên máy: không mã hồ sơ, không tên, không gửi đi đâu. Không đổi API, header bảo mật hay thư viện.

## Câu hỏi còn mở

- Không có.
