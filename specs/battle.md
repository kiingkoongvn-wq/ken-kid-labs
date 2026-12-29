# Spec: Brain Battle, game đối kháng với máy

- **Mã tiền tố:** `BTL`
- **Trạng thái:** đợt 1 đã lên trang thật; đợt 2 (26/12/2026): đối thủ là quái vật, nhiều chiêu nguyên tố, khiên lục giác. Kết quả lưu ở máy chủ từ [luu-db.md](luu-db.md); đợt 3 (26/12/2026): thêm môn Tiếng Anh và Tiếng Việt
- **File liên quan:** `lib/game/battle.ts` (logic thuần), `lib/game/language.ts` (câu tiếng Anh, tiếng Việt), `components/Battle.tsx`, `components/battle/cast.ts` (nhân vật và chiêu), `components/battle/Fighter.tsx`, `components/battle/Monster.tsx`,
  `components/battle/Stage.tsx`, `components/battle/Effects.tsx` (bản 2D),
  `components/battle/View3D.tsx`, `components/battle/arena3d/` (bản 3D), `app/battle/page.tsx`, `components/Home.tsx`, `app/parents/page.tsx`, `app/globals.css`

## Mục tiêu

Bé chọn một chiến binh rồi đấu 1–1 với máy bằng câu hỏi Toán, Khoa học, Tiếng Anh và Tiếng Việt có sẵn trong các trò khác. Hai bên cùng làm một câu có đồng hồ:
trả lời đúng là ra đòn, càng nhanh càng đau; sai hay chậm thì đối thủ chém. Hết máu là K.O. Chủ dự án muốn luật chơi theo kiểu
đối kháng trả lời nhanh đã thấy ở một trang học tiếng Nhật, và nhân vật cũng dáng người, đánh nhau có hiệu ứng như vậy;
hình, tên, chữ và mã nguồn ở đây tự làm, không chép hình của trang nào.

## Ngoài phạm vi

- Đấu với người khác chung máy. (Sửa 12/2026: đấu 2 người qua mạng và bảng xếp hạng làm ở [duel.md](duel.md), theo yêu cầu mới của chủ dự án.)
- Soạn câu hỏi mới: dùng ngân hàng Science tầng 1–3, sáu mẫu số âm của Math Dojo, từ vựng của Memory Match và STEM Reading, câu
  chính tả của Quái Vật Tiếng Việt. Dạng xếp chữ (build, order) và dạng chọn cả câu (sentence, đề nào cũng giống nhau) không dùng.

## Luật (đợt 1)

- Mỗi bên 100 máu, tối đa 15 câu. Giới hạn mỗi câu: Toán 15 giây; Khoa học 20 giây, riêng mức Hard 30 giây (câu dài); Tiếng Anh và Tiếng Việt 20 giây.
- Máy: mỗi câu định sẵn theo seed là đúng hay sai và ra đòn lúc nào. Mức Easy / Medium / Hard: tỉ lệ đúng 50 / 65 / 80%, ra đòn
  trong khoảng 55–80 / 45–75 / 35–70% thời gian, mỗi đòn 9 / 11 / 13 máu. Trước khi chém máy vung tay 1,5 giây.

## Tiêu chí chấp nhận

### Logic

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| BTL-01 | (Sửa 12/2026, BTL-26..28: thêm hai môn; `mix` nay xoay vòng bốn môn; câu tiếng Việt có thể chỉ có 2 lựa chọn.) `newBattle({ subject, level, seed })` với `subject` là `math`, `science`, `mix`, `english`, `vietnamese` và `level` 1–3 cho 15 câu không trùng, mỗi câu 3–4 lựa chọn khác nhau (Tiếng Việt: 2–4), đúng một đáp án, có lời giải thích. Cùng đầu vào thì cùng trận; đáp án đúng nằm ở mọi vị trí. `mix` lần lượt Toán, Khoa học, Tiếng Anh, Tiếng Việt. Câu Toán: đáp án đúng bằng giá trị của phép tính, và lựa chọn đối xứng quanh 0 (a, −a, b, −b với b gần a) nên không đoán được đáp án nếu chỉ nhìn các lựa chọn. | unit |
| BTL-02 | Trả lời đúng: đối thủ mất 8–16 máu, trả lời càng nhanh mất càng nhiều; hết câu đó, máy chưa kịp ra đòn thì không ra đòn nữa. | unit |
| BTL-03 | Ba câu đúng liên tiếp (3, 6, 9 …) thì đòn đó là tuyệt chiêu, mạnh gấp 1,5 lần (làm tròn). Trả lời sai hay hết giờ thì chuỗi về 0. | unit |
| BTL-04 | Máy định đúng câu này: tới giờ thì vung tay 1,5 giây rồi chém. Trả lời đúng khi máy đang vung tay là đỡ đòn: chỉ mất 2 máu và không bao giờ bị K.O. vì đòn đỡ; đòn của bé vẫn trúng. Máy đã chém rồi thì bé vẫn trả lời và ra đòn được. | unit |
| BTL-05 | (Sửa 12/2026, BTL-31: trả lời sai thì luôn bị đánh; trước đây chỉ khi máy định đúng câu đó.) Trả lời sai: bé không ra đòn và máy chém ngay. Hết giờ mà chưa trả lời thì lỡ lượt. | unit |
| BTL-06 | Máu một bên về 0 thì trận kết thúc (`won` / `lost`), máu không âm. Hết 15 câu: ai nhiều máu hơn thì thắng, bằng nhau là hòa (`draw`). Sau khi kết thúc hay sau khi đã trả lời, bấm thêm không đổi gì. | unit |
| BTL-07 | Công bằng ở mọi mức: bé đúng 80% số câu, trả lời ở giữa thời gian thì thắng ít nhất 80% số trận ở mức Easy và hơn nửa số trận ở mức Hard; bé sai hết thì không thắng trận nào. | unit |
| BTL-08 | (Sửa 12/2026, SAV-06: bản trên máy là tổng từ mọi máy, đồng bộ với máy chủ.) Thành tích lưu ở `localStorage` khóa `kl_battle_<mã hồ sơ>`, chỉ gồm `wins`, `losses`, `draws`, `streak`, `best` là số nguyên 0–9999; thắng thì `streak` tăng, thua thì về 0, hòa giữ nguyên. Dữ liệu hỏng thì coi là 0; bộ nhớ lỗi thì không ném lỗi; hai bé riêng nhau. | unit |

### Giao diện (`/battle`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| BTL-09 | Sảnh có thẻ "Brain Battle" là liên kết thường tới `/battle`. Chưa đăng nhập thì `/battle` hiện "Please choose your player first." và liên kết về `/`. | e2e |
| BTL-10 | (Sửa 12/2026, BTL-26: 3 môn thành 5 môn.) Màn chọn có 4 chiến binh, 5 môn (Math, Science, English, Vietnamese, Mix), 3 mức (nút có `aria-pressed`), thành tích và nút "Fight!". Bấm thì đếm 3, 2, 1 rồi vào trận. | e2e |
| BTL-11 | Trong trận thấy máu hai bên bằng số, "Round N of 15", đồng hồ, câu hỏi và các nút đáp án cao ít nhất 48 px, bấm được bằng phím 1–4. Trả lời đúng: máu đối thủ giảm, hiện "Hit!" (đỡ đòn: "Blocked!"; tuyệt chiêu: tên chiêu), rồi tự sang câu sau. | e2e |
| BTL-12 | Trả lời sai hay hết giờ: đồng hồ dừng, hiện đáp án đúng kèm lời giải thích (bài toán: mỗi bước một dòng), chờ bé bấm "Next". Giữ phím Enter không làm lướt qua lời giải thích. | e2e |
| BTL-13 | Kết thúc trận: "K.O.!" hay hết câu, tiêu đề thắng / thua / hòa, số câu đúng, danh sách câu sai kèm đáp án đúng, nút "Fight again" và "Change fighter". Thắng ở **mọi mức** đều được mở đúng một rương sticker; thua thì có lời động viên, không có rương. | e2e |
| BTL-14 | Rời tab hay máy bị đứng thì đồng hồ không trôi: mỗi nhịp tính nhiều nhất 0,25 giây. | unit |
| BTL-15 | Trên điện thoại 390 × 844, câu hỏi và mọi nút đáp án nằm trọn trong màn hình lúc vào câu; không cuộn ngang kể cả lúc ra đòn; axe không báo lỗi nặng ở màn chọn, trong trận, sau khi trả lời đúng và sai, và ở màn kết quả. Hoạt ảnh tắt khi bé chọn giảm chuyển động. | e2e |
| BTL-17 | Trong 0,3 giây đầu của một câu, bấm vào đáp án không tính: bấm đúp "Next" không tự chọn đáp án của câu sau. | e2e |
| BTL-18 | Màn chọn trên điện thoại (390 × 664): nút "Fight!" luôn thấy được mà không cần cuộn. Điện thoại xoay ngang (844 × 390): võ đài và câu hỏi nằm hai cột, mọi nút đáp án nằm trong màn hình lúc vào câu. | e2e |
| BTL-19 | Bốn chiến binh dáng người tự vẽ, mỗi người một vũ khí và một tuyệt chiêu: Ren (kiếm, "Crimson Slash"), Sora (phi tiêu, "Shuriken Storm"), Yuki (đao dài, "Snow Moon"), Tora (chùy, "Thunder Drum"). Tay, chân, vũ khí cử động riêng khi đứng thủ, vung tay, ra đòn, trúng đòn, ngã và ăn mừng. Ra đòn thì cảnh tối đi, có vệt chém và chữ tượng thanh; đỡ đòn thì hiện khiên lục giác (Sửa 12/2026, xem BTL-25; trước là khúc gỗ thế thân). Đây là bản 2D (xem BTL-22), cùng thiết kế với bản 3D. | e2e |
| BTL-20 | Máy tính (từ 900 × 620): cảnh đền mùa thu phủ kín màn hình, câu hỏi là một bảng nổi ở giữa phía dưới, thanh máu ở đáy; bảng câu hỏi không che mặt chiến binh lúc đang hỏi, và khi đọc lời giải thích thì nút "Next" nằm trong màn hình. Trả lời sai mà bị đánh thì lời giải thích hiện sau khi đòn diễn xong (0,9 giây; K.O. 2,2 giây) để bảng không che đòn; bé chọn giảm chuyển động thì hiện ngay. Màn chọn ghi môn và mức đang chọn trên nút "Fight!". Chữ trong nút đáp án không tràn ra ngoài ở màn rộng 360. | e2e |
| BTL-21 | Trận đấu là cảnh 3D (WebGL2) với nhân vật 3D ở cả màn chọn, trong trận và màn kết quả: cảnh đền mùa thu, hai chiến binh đứng thủ, lao tới, chém, đỡ, văng ra, ngã, ăn mừng; mỗi người nhiều chiêu (Sửa 12/2026, xem BTL-23), tuyệt chiêu hai nhịp có phát sáng; máy quay lắc nhẹ, áp sát khi ra tuyệt chiêu và K.O. Mọi đòn trong trận đều được diễn, không chỉ đòn đầu. Mô hình, bộ vẽ và hiệu ứng đều tự viết trong repo: không thư viện mới, không tải mô hình, ảnh hay âm thanh. Lóe sáng toàn màn hình nhiều nhất một lần mỗi tuyệt chiêu và luôn trong suốt một phần. | e2e, unit |
| BTL-22 | Máy không có WebGL2, mất ngữ cảnh đồ họa giữa trận, hay bé chọn giảm chuyển động: tự chuyển sang bản 2D, trận đấu tiếp tục, không báo lỗi. Máy chậm thì cảnh 3D tự hạ độ nét, kể cả khi mỗi khung hình lâu hơn 0,4 giây; một lần khựng do chuyển tab thì không hạ. | e2e, unit |
| BTL-23 | Mỗi chiến binh có bốn chiêu thường và hai tuyệt chiêu, mỗi quái vật có bốn chiêu (tuyệt chiêu của quái vật chỉ dùng ở bản đồ, MAP-19); trong một nhân vật tên chiêu không trùng. Các đòn liên tiếp của một bên dùng lần lượt từng chiêu, tên tiếng Anh kèm tiếng Nhật hiện khi ra đòn. Cả trò có đủ lửa, gió, đất, sét, băng và bùa chú; có vòng phép, bùa bay, lốc xoáy, cột lửa, gai đá, sét đánh. Mọi hiệu ứng vẽ được ở mọi thời điểm của đòn, tự tắt khi đòn xong. | unit, e2e |
| BTL-24 | Đối thủ do máy điều khiển là quái vật tự thiết kế, chọn theo seed: Drago (rồng lửa), Kongo (khỉ khổng lồ), Raiju (thú sét), Gale (chim bão), Golmo (người băng khổng lồ). Quái vật to hơn chiến binh rõ rệt, có động tác đứng thủ, gồng, ra đòn, trúng đòn, ngã; lúc gồng thì vòng phép sáng dưới chân. Bản 2D cũng là quái vật đó. Bé vẫn chọn một trong bốn chiến binh. Quái vật không máu me, không đáng sợ với trẻ nhỏ. | unit, e2e |
| BTL-25 | Đỡ được đòn thì chiến binh có khiên cầu ghép từ các ô lục giác phát sáng, đòn của quái vật nổ trên mặt khiên, rồi khiên tan, chiến binh mới lao sang đánh trả. Có ở cả bản 3D và 2D. | e2e |
| BTL-26 | Môn `english`: đề hỏi từ khớp với gợi ý hay nghĩa tiếng Anh, 4 lựa chọn là từ cùng chủ đề. Mức Easy lấy từ và gợi ý của Memory Match; Medium lấy bảng từ của STEM Reading mức 1–2; Hard lấy mức 3. Không có lựa chọn nào khác cũng đúng với gợi ý (cùng từ dạng số ít, số nhiều, hay cặp nghĩa gần nhau đã liệt kê; lỗi đã gặp ở review: "gases that trap heat" có cả `greenhouse gases` và `water vapor`); đáp án không nằm sẵn trong đề; từ mà nghĩa chỉ hiểu được trong bài đọc thì không dùng. Giải thích gồm nghĩa và, nếu có, một câu ví dụ hiểu được khi đứng riêng (không mở đầu bằng This, It, They…; tối đa 140 ký tự) hay một sự thật ngắn. Mỗi trận đi qua đủ 5 chủ đề. | unit |
| BTL-27 | Môn `vietnamese`: lấy câu của Quái Vật Tiếng Việt, Easy là chương 1–5, Medium chương 6–9, Hard chương 11–20. Dạng điền: chọn tiếng đúng cho chỗ trống `___` (câu khuyết một phần tiếng thì lựa chọn là cả tiếng). Dạng tìm lỗi: chọn từ viết sai trong 4 từ của câu; đáp án hiện dạng "từ sai → từ đúng" ở phần giải thích và danh sách câu sai, để bé không nhớ nhầm chữ sai. Câu có sẵn đáp án trong đề thì không dùng. Đáp án khớp với kho câu gốc. Mỗi trận đi qua đủ các chương của mức (tối đa 10). | unit |
| BTL-28 | Hai môn mới có ở **mọi mức** và được lưu như môn cũ, chung bảng `kid_attempts` và `kid_battles`: mã dạng câu là `battle.en_<chủ đề>` và `battle.vi_<quái vật>`, đáp án chỉ gửi vị trí lựa chọn. `POST /api/battles` nhận `english`, `vietnamese`; môn lạ vẫn bị 400. Migration `0012_battle_subjects.sql` chỉ nới ràng buộc `kid_battles_subject_check`, không đụng dữ liệu hay quyền. Trang `/history`, `/admin` hiện tên môn; phần "hay sai trong trận" gọi tên chủ đề từ vựng hay lỗi chính tả. | unit, e2e |
| BTL-29 | Trong trận, chữ tiếng Việt (đề, lựa chọn, giải thích, danh sách câu sai) có `lang="vi"`; mọi nút đáp án của hai môn mới vừa màn hình điện thoại, chữ không tràn. Trang `/parents` nói Brain Battle dùng bốn môn. | e2e |
| BTL-30 | Lỗi đã gặp: chơi trên điện thoại, võ đài thu nhỏ khi hiện lời giải thích rồi phóng to ở câu sau, và đổi cỡ khi thanh địa chỉ ẩn hiện. Trong trận trên điện thoại (đứng và ngang), võ đài giữ **đúng một kích thước và một chỗ** từ lúc đếm ngược tới hết trận: lúc hỏi, ra đòn, trả lời sai, đọc giải thích, sang câu. Trang không cuộn; câu dài hay lời giải thích dài thì chỉ phần câu hỏi cuộn bên trong, nút "Next" luôn thấy được, và câu mới luôn mở ra từ đầu dù câu trước đang cuộn (lỗi đã gặp ở review). Màn 360 × 640 thấy trọn cả bốn đáp án với câu dài thường gặp. Chạm đúp không phóng to trang; vẫn phóng to bằng hai ngón được. | e2e |
| BTL-31 | Lỗi đã gặp: thỉnh thoảng trả lời sai mà quái vật không đánh. Trả lời sai thì quái vật **luôn** đánh trả ngay, ở mọi mức, kể cả câu máy định bỏ qua hay đã đánh trước đó trong câu. Hết giờ mà quái vật chưa đánh lần nào trong câu thì nó cũng đánh. Đòn đó luôn được diễn. | unit, e2e |
| BTL-16 | (Sửa 12/2026, SAV-13: trận đấu nay được gửi lên máy chủ; SLP-01: sticker gửi kèm mã bé đang chơi.) Quyền riêng tư: không request ra ngoài; xong trận chỉ gửi `/api/battles`, `/api/attempts`, `/api/save` và sticker mở được, không có chữ của câu hỏi hay tên bé. Trang `/parents` nói rõ Brain Battle ghi gì. | e2e |

## Quy ước cho test

- `/battle?subject=<math|science|mix|english|vietnamese>&level=<1-3>&fighter=<ren|sora|yuki|tora>&seed=<số nguyên dương>`: bỏ qua màn chọn và đếm ngược. Môn, chiến binh hay mức lạ thì hiện màn chọn như thường; `seed` lạ thì lấy số ngẫu nhiên.
- Thêm `&view=2d` để dùng bản 2D. Cảnh 3D là `btl-3d` (canvas, có `data-ready="true"` khi đã dựng xong, `data-strike` là số thứ tự đòn đang được vẽ, `data-move` là tên chiêu đó, `data-shield` là số thứ tự đòn có khiên đã vẽ, `data-aura` là vòng phép lúc quái vật gồng).
- `data-testid`: `btl-question` (câu hỏi), `btl-choices` (nút đáp án), `btl-hp-me`, `btl-hp-foe` (chữ số máu), `btl-feedback`, `btl-result`, `btl-move` (tên chiêu đang diễn), `btl-shield` (khiên bản 2D), `btl-foul` (đòn của quái vật nổ trên khiên, bản 2D), `btl-circle` (vòng phép lúc gồng, bản 2D). `btl-foe` có `data-who` là mã quái vật.

## Bảo mật và dữ liệu cá nhân

Không biến môi trường hay thư viện mới. Dữ liệu gửi lên máy chủ: xem SAV-09, SAV-13. `localStorage` không có tên bé hay chữ của câu hỏi.

## Câu hỏi còn mở

Không có.
