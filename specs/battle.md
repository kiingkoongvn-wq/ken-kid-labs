# Spec: Brain Battle, game đối kháng với máy

- **Mã tiền tố:** `BTL`
- **Trạng thái:** đợt 1 đã lên trang thật; đợt 2 (26/12/2026): đối thủ là quái vật, nhiều chiêu nguyên tố, khiên lục giác. Kết quả vẫn lưu trên máy của bé
- **File liên quan:** `lib/game/battle.ts` (logic thuần), `components/Battle.tsx`, `components/battle/cast.ts` (nhân vật và chiêu), `components/battle/Fighter.tsx`, `components/battle/Monster.tsx`,
  `components/battle/Stage.tsx`, `components/battle/Effects.tsx` (bản 2D),
  `components/battle/View3D.tsx`, `components/battle/arena3d/` (bản 3D), `app/battle/page.tsx`, `components/Home.tsx`, `app/parents/page.tsx`, `app/globals.css`

## Mục tiêu

Bé chọn một chiến binh rồi đấu 1–1 với máy bằng câu hỏi Toán và Khoa học có sẵn. Hai bên cùng làm một câu có đồng hồ:
trả lời đúng là ra đòn, càng nhanh càng đau; sai hay chậm thì đối thủ chém. Hết máu là K.O. Chủ dự án muốn luật chơi theo kiểu
đối kháng trả lời nhanh đã thấy ở một trang học tiếng Nhật, và nhân vật cũng dáng người, đánh nhau có hiệu ứng như vậy;
hình, tên, chữ và mã nguồn ở đây tự làm, không chép hình của trang nào.

## Ngoài phạm vi

- Đấu với người khác, qua mạng hay chung máy (chủ dự án chọn chỉ đấu với máy); bảng xếp hạng.
- Gửi kết quả lên Supabase: cần thêm game mới vào ràng buộc của bảng kết quả (migration), làm ở đợt sau. Vì vậy trận đấu
  **chưa** hiện trong My Progress và biểu đồ ở `/admin`.
- Câu hỏi mới: dùng ngân hàng Science tầng 1–3 và sáu mẫu số âm của Math Dojo.

## Luật (đợt 1)

- Mỗi bên 100 máu, tối đa 15 câu. Giới hạn mỗi câu: Toán 15 giây; Khoa học 20 giây, riêng mức Hard 30 giây (câu dài).
- Máy: mỗi câu định sẵn theo seed là đúng hay sai và ra đòn lúc nào. Mức Easy / Medium / Hard: tỉ lệ đúng 50 / 65 / 80%, ra đòn
  trong khoảng 55–80 / 45–75 / 35–70% thời gian, mỗi đòn 9 / 11 / 13 máu. Trước khi chém máy vung tay 1,5 giây.

## Tiêu chí chấp nhận

### Logic

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| BTL-01 | `newBattle({ subject, level, seed })` với `subject` là `math`, `science`, `mix` và `level` 1–3 cho 15 câu không trùng, mỗi câu 3–4 lựa chọn khác nhau, đúng một đáp án, có lời giải thích. Cùng đầu vào thì cùng trận; đáp án đúng nằm ở mọi vị trí. `mix` xen kẽ Toán và Khoa học. Câu Toán: đáp án đúng bằng giá trị của phép tính, và lựa chọn đối xứng quanh 0 (a, −a, b, −b với b gần a) nên không đoán được đáp án nếu chỉ nhìn các lựa chọn. | unit |
| BTL-02 | Trả lời đúng: đối thủ mất 8–16 máu, trả lời càng nhanh mất càng nhiều; hết câu đó, máy chưa kịp ra đòn thì không ra đòn nữa. | unit |
| BTL-03 | Ba câu đúng liên tiếp (3, 6, 9 …) thì đòn đó là tuyệt chiêu, mạnh gấp 1,5 lần (làm tròn). Trả lời sai hay hết giờ thì chuỗi về 0. | unit |
| BTL-04 | Máy định đúng câu này: tới giờ thì vung tay 1,5 giây rồi chém. Trả lời đúng khi máy đang vung tay là đỡ đòn: chỉ mất 2 máu và không bao giờ bị K.O. vì đòn đỡ; đòn của bé vẫn trúng. Máy đã chém rồi thì bé vẫn trả lời và ra đòn được. | unit |
| BTL-05 | Trả lời sai: bé không ra đòn; nếu máy định đúng và chưa chém thì chém ngay. Hết giờ mà chưa trả lời thì lỡ lượt. | unit |
| BTL-06 | Máu một bên về 0 thì trận kết thúc (`won` / `lost`), máu không âm. Hết 15 câu: ai nhiều máu hơn thì thắng, bằng nhau là hòa (`draw`). Sau khi kết thúc hay sau khi đã trả lời, bấm thêm không đổi gì. | unit |
| BTL-07 | Công bằng ở mọi mức: bé đúng 80% số câu, trả lời ở giữa thời gian thì thắng ít nhất 80% số trận ở mức Easy và hơn nửa số trận ở mức Hard; bé sai hết thì không thắng trận nào. | unit |
| BTL-08 | Thành tích lưu ở `localStorage` khóa `kl_battle_<mã hồ sơ>`, chỉ gồm `wins`, `losses`, `draws`, `streak`, `best` là số nguyên 0–9999; thắng thì `streak` tăng, thua thì về 0, hòa giữ nguyên. Dữ liệu hỏng thì coi là 0; bộ nhớ lỗi thì không ném lỗi; hai bé riêng nhau. | unit |

### Giao diện (`/battle`)

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| BTL-09 | Sảnh có thẻ "Brain Battle" là liên kết thường tới `/battle`. Chưa đăng nhập thì `/battle` hiện "Please choose your player first." và liên kết về `/`. | e2e |
| BTL-10 | Màn chọn có 4 chiến binh, 3 môn, 3 mức (nút có `aria-pressed`), thành tích và nút "Fight!". Bấm thì đếm 3, 2, 1 rồi vào trận. | e2e |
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
| BTL-23 | Mỗi chiến binh có bốn chiêu thường và hai tuyệt chiêu, mỗi quái vật có bốn chiêu; trong một nhân vật tên chiêu không trùng. Các đòn liên tiếp của một bên dùng lần lượt từng chiêu, tên tiếng Anh kèm tiếng Nhật hiện khi ra đòn. Cả trò có đủ lửa, gió, đất, sét, băng và bùa chú; có vòng phép, bùa bay, lốc xoáy, cột lửa, gai đá, sét đánh. Mọi hiệu ứng vẽ được ở mọi thời điểm của đòn, tự tắt khi đòn xong. | unit, e2e |
| BTL-24 | Đối thủ do máy điều khiển là quái vật tự thiết kế, chọn theo seed: Drago (rồng lửa), Kongo (khỉ khổng lồ), Raiju (thú sét), Gale (chim bão), Golmo (người băng khổng lồ). Quái vật to hơn chiến binh rõ rệt, có động tác đứng thủ, gồng, ra đòn, trúng đòn, ngã; lúc gồng thì vòng phép sáng dưới chân. Bản 2D cũng là quái vật đó. Bé vẫn chọn một trong bốn chiến binh. Quái vật không máu me, không đáng sợ với trẻ nhỏ. | unit, e2e |
| BTL-25 | Đỡ được đòn thì chiến binh có khiên cầu ghép từ các ô lục giác phát sáng, đòn của quái vật nổ trên mặt khiên, rồi khiên tan, chiến binh mới lao sang đánh trả. Có ở cả bản 3D và 2D. | e2e |
| BTL-16 | Quyền riêng tư: trận đấu không gửi câu trả lời lên máy chủ, không request ra ngoài; chỉ sticker mở được gửi `/api/stickers` như mọi rương. Trang `/parents` nói rõ Brain Battle chỉ lưu số trận thắng, thua, hòa trên máy của bé. | e2e |

## Quy ước cho test

- `/battle?subject=<math|science|mix>&level=<1-3>&fighter=<ren|sora|yuki|tora>&seed=<số nguyên dương>`: bỏ qua màn chọn và đếm ngược. Môn, chiến binh hay mức lạ thì hiện màn chọn như thường; `seed` lạ thì lấy số ngẫu nhiên.
- Thêm `&view=2d` để dùng bản 2D. Cảnh 3D là `btl-3d` (canvas, có `data-ready="true"` khi đã dựng xong, `data-strike` là số thứ tự đòn đang được vẽ, `data-move` là tên chiêu đó, `data-shield` là số thứ tự đòn có khiên đã vẽ, `data-aura` là vòng phép lúc quái vật gồng).
- `data-testid`: `btl-question` (câu hỏi), `btl-choices` (nút đáp án), `btl-hp-me`, `btl-hp-foe` (chữ số máu), `btl-feedback`, `btl-result`, `btl-move` (tên chiêu đang diễn), `btl-shield` (khiên bản 2D), `btl-foul` (đòn của quái vật nổ trên khiên, bản 2D), `btl-circle` (vòng phép lúc gồng, bản 2D). `btl-foe` có `data-who` là mã quái vật.

## Bảo mật và dữ liệu cá nhân

Không route handler, migration, biến môi trường hay thư viện mới. `localStorage` chỉ có năm số đếm, không tên, không câu trả lời.

## Câu hỏi còn mở

- Có ghi kết quả trận đấu lên máy chủ để bố mẹ xem không (cần migration).
