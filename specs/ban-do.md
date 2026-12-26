# Spec: Brain Battle, bản đồ phiêu lưu (đợt 1, 2 và 3)

Trạng thái: đã duyệt ngày 26/12/2026 · Phiên bản 3 (đợt 2: MAP-18..25, đợt 3: MAP-26..34) · File liên quan: `lib/game/adventure.ts`, `lib/game/stageBattle.ts`, `lib/game/elementary.ts`, `content/science-elementary.json`, `components/Battle.tsx`, `components/battle/MapScreen.tsx`, `app/battle/map/`, `components/battle/looks.ts`, `components/battle/arena3d/bosses.ts`, `components/battle/arena3d/gear.ts`, `lib/game/gear.ts`, `components/battle/GearScreen.tsx`, `components/battle/ItemArt.tsx`, `components/battle/arena3d/items.ts`, `app/battle/gear/`, `supabase/migrations/0013_adventure_map.sql`

## Mục đích

Bé đi qua 5 vùng từ 小4 tới 中2. Mỗi vùng có 10 chặng rồi trận cuối vùng. Mỗi chặng nhiều câu hơn và quái vật ra đòn nhanh hơn chặng trước; đủ 2 sao mới được đi tiếp. Chế độ đấu cũ (specs/battle.md) giữ nguyên, tên là Quick Fight.

## Tiêu chí

| Mã | Khi … thì … | Kiểm bằng |
|---|---|---|
| MAP-01 | Có 55 chặng: 5 vùng (小4, 小5, 小6, 中1, 中2), mỗi vùng 10 chặng rồi 1 trận cuối vùng. Số câu của vùng thứ r (từ 0): chặng 1 là 6 + 2r, mỗi chặng sau thêm đúng 1 câu, trận cuối vùng 18 + 2r. Nhiều nhất 26 câu. | unit |
| MAP-02 | Qua **mỗi chặng** trong cả 55 chặng, quái vật vung tay sớm hơn và đòn tới nhanh hơn chặng trước (thời gian vung tay từ 1,5 giây xuống 0,9 giây), không có chặng nào chậm lại. Trong 1 giây đầu của câu quái vật không vung tay. | unit |
| MAP-03 | Trận dài thì quái vật có nhiều máu hơn và mỗi đòn của nó nhẹ hơn (sửa 12/2026: trận cuối vùng theo MAP-35). Ở **mọi chặng**: bé đúng 90% ở nhịp vừa phải thắng ít nhất 85% số trận; bé đoán bừa (đúng 25%) thắng không quá 15%. Hết câu mà chưa ai K.O. thì so phần trăm máu còn lại. | unit |
| MAP-04 | Sao: thắng và đúng từ 90% số câu đã hỏi là 3 sao, từ 70% là 2 sao, thắng dưới 70% là 1 sao, thua hay hòa là 0 sao. Chặng giữ số sao cao nhất; đánh lại kém hơn không mất sao. | unit |
| MAP-05 | Từ 2 sao trở lên mới mở chặng sau; trận cuối vùng từ 2 sao mới mở vùng sau. Vùng của lớp trong hồ sơ (7 là 中1, 8 và 9 là 中2) và các vùng thấp hơn mở sẵn chặng 1. Mở `/battle/map?stage=` của chặng còn khóa thì hiện bản đồ, không vào trận. | unit, e2e |
| MAP-06 | Thua 3 lần liền ở một chặng thì từ lần sau mỗi câu của chặng đó thêm 5 giây, tới khi bé thắng. Cách chấm sao không đổi. Số lần thua chỉ lưu trên máy. | unit |
| MAP-07 | Mỗi trận trộn theo vòng: Toán, Khoa học, Tiếng Anh, Toán, Khoa học, Tiếng Việt. Câu lấy từ **kho chung với các trò khác**: Tiếng Anh, Tiếng Việt như BTL-26, BTL-27 (小4, 小5 mức Easy; 小6, 中1 mức Medium; 中2 mức Hard), Khoa học 中1 là Science Quiz tầng 3 (chặng 1–7) rồi tầng 3–4, 中2 là tầng 3–4 (chặng 1–3) rồi tầng 4 (sửa 12/2026, lỗi đã gặp: 中1 lấy tầng 1–2 nên hỏi "cây hút nước bằng gì", dễ hơn 小6), Toán 中1 và 中2 là các dạng của Math Dojo. Trong vùng: chặng 1–3 dễ, 4–7 vừa, 8–10 khó, trận cuối vùng trộn cả ba. Không câu nào trùng trong một trận; lựa chọn khác nhau; có giải thích; cùng seed cùng trận. Giờ mỗi câu: Toán 25 giây (中1, 中2 30 giây), Khoa học 25 giây (中1, 中2 30 giây), hai môn tiếng 20 giây. | unit |
| MAP-08 | Toán 小4–小6 tự sinh số, có ở cả ba mức, đề tiếng Anh kèm thuật ngữ Nhật: 小4 chia, làm tròn, số thập phân với số nguyên, phân số cùng mẫu, diện tích chữ nhật, góc, thứ tự phép tính; 小5 nhân chia số thập phân, phân số khác mẫu, phần trăm, vận tốc, trung bình, thể tích, bội và ước, diện tích tam giác; 小6 nhân chia phân số, tỉ số, hình tròn (3,14), tỉ lệ thuận và nghịch, chữ thay số, số cách sắp xếp. Đáp án đúng khi tính lại độc lập từ chữ trên đề; không có hai lựa chọn cùng giá trị; không có số âm; đáp án nằm ở mọi vị trí, và không đoán được chỉ nhờ là số lớn nhất hay nhỏ nhất (mỗi dạng, mỗi mức không quá 65%). | unit |
| MAP-09 | `content/science-elementary.json`: 小4, 小5, 小6 mỗi lớp ít nhất 30 câu, mỗi mức ít nhất 10; 4 lựa chọn khác nhau, giải thích có thuật ngữ Nhật, chủ đề là một trong 5 chủ đề Khoa học, id và câu hỏi không trùng nhau hay trùng Science Quiz. Đáp án đúng không phải lúc nào cũng là lựa chọn dài nhất (nhiều nhất 45% số câu). Không liên kết hay mã (SEC-09). | unit |
| MAP-10 | Sao từng chặng lưu ở `kl_map_<mã hồ sơ>` và trong bản tiến độ trên máy chủ (`map.stars`, 55 số 0–3), gộp hai máy lấy số cao hơn. Dữ liệu hỏng thì về 0. Trang cũ còn mở (chưa biết bản đồ) gửi tiến độ lên thì máy chủ giữ nguyên sao đang có. (Sửa 12/2026, xem MAP-29: cùng chỗ này có thêm `items` và `worn`.) | unit |
| MAP-11 | Từng câu và từng trận lưu chung `kid_attempts`, `kid_battles` như Quick Fight. Trận trên bản đồ có `stage` 1–55, môn `mix`, tối đa số câu của chặng đó; `foe_hp` là phần trăm máu còn lại. `stage` lạ hay quá số câu thì 400. Migration `0013_adventure_map.sql` chỉ thêm cột `stage` (cho để trống) và nới số câu lên 30; dữ liệu cũ, quyền và RLS không đổi, code cũ vẫn ghi được. | unit |
| MAP-12 | `/battle/map`: 5 nút vùng có số sao, mỗi vùng một cảnh nền riêng, đường đi nối 11 điểm. Điểm đã qua hiện số sao, điểm đang tới nổi bật, điểm khóa có ổ khóa và không bấm được; trạng thái đọc được bằng trình đọc màn hình. Bảng chặng hiện quái vật, số câu, chủ đề, sao cao nhất, chọn chiến binh và nút "Fight!"; mở trang là chọn sẵn chặng nên chơi tiếp. | e2e |
| MAP-13 | Vào trận hiện số chặng và "Round x of N" đúng số câu. Màn kết quả hiện số sao; đủ 2 sao có "Next stage", thiếu thì nói cần gì để qua và có "Try again"; đánh lại chặng đã đủ 2 sao mà kém hơn thì nói vẫn giữ sao cũ và vẫn có "Next stage"; luôn có đường về bản đồ và danh sách câu sai. Sao được lưu ngay khi trận xong, kể cả khi bé đóng trang trước màn kết quả. | e2e |
| MAP-14 | `/battle` và `/battle/map` có hai thẻ "Quick Fight" và "Adventure Map" để qua lại. Quick Fight chơi như cũ: 15 câu, 100 máu, cùng seed cùng trận (trừ khi sửa nội dung một câu sai, như nghĩa của từ "insulation" 12/2026). | unit, e2e |
| MAP-15 | `/history` ghi rõ trận nào ở bản đồ và tổng số sao. `/admin` cho bố mẹ thấy bé đang ở vùng nào, chặng nào, bao nhiêu sao, và trận nào ở bản đồ. `/parents` nói bản đồ lưu gì. | unit, e2e |
| MAP-16 | Bé này không đọc hay ghi được bản đồ của bé khác: mã hồ sơ lấy từ cookie. Khóa trên máy chỉ có mã hồ sơ, số và mã vật phẩm (sửa 12/2026, xem MAP-29), không có tên hay chữ câu hỏi. Không request ra ngoài. | unit, e2e |
| MAP-17 | Điện thoại 390 × 844 và rộng 360: không cuộn ngang, nút ít nhất 44px, axe không báo lỗi nặng ở bản đồ và màn kết quả. Kho câu hỏi không nằm trong mã tải của sảnh. | e2e, unit |
| MAP-18 | Quái vật lên cấp theo vùng, năm hình dạng: 小4 quái vật con, nhỏ, màu nhạt; 小5 lớn hơn, có sừng; 小6 thêm giáp vai và ngực; 中1 giáp kín, mắt và vân phát sáng; 中2 khổng lồ, có gai năng lượng sau lưng. Trong một vùng, cùng một con thì chặng sau to hơn chặng trước. Quick Fight giữ hình cũ. Tên hiện theo cấp ("Baby Drago", "Horned Drago", "Iron Drago", "Rune Drago", "Titan Drago"), bảng chặng ghi "Lv." bằng số chặng. | unit, e2e |
| MAP-19 | Số chiêu theo cấp: 小4 hai chiêu, 小5 ba, từ 小6 bốn, 中2 cứ bốn đòn có một tuyệt chiêu. Quick Fight như BTL-23. | unit |
| MAP-20 | Hiệu ứng quanh quái vật tăng theo cấp: tia lửa nhỏ; vòng phép dưới chân; hào quang; hai vòng phép, đất nứt và rung màn hình khi ra đòn; sét và lửa cùng lúc, trời đổi màu. Màu trời và đất theo vùng. Máy chậm thì tự bỏ bớt hiệu ứng quanh người, luật không đổi. | unit |
| MAP-21 | Trận cuối vùng là một trong năm boss thiết kế riêng, có cả bản 3D và 2D: Kaede (楓の大樹), Tengu (大天狗), Setsuga (雪男の王), Narukami (雷将), Ryuo (炎竜王). Boss cao hơn mọi quái vật thường trong vùng của nó, có bốn chiêu và một tuyệt chiêu, không xuất hiện ở Quick Fight. Lịch sử và trang admin ghi đúng tên. | unit, e2e |
| MAP-22 | Khi boss còn từ nửa máu trở xuống: đổi dạng (to hơn, đổi màu, hào quang mạnh), hiện "Boss power up!" một lần, sau khi đòn đang diễn xong (sửa 12/2026, xem MAP-36), khoảng 2,4 giây rồi tự mất (kể cả khi giảm chuyển động), vung tay nhanh hơn 20% và mỗi đòn mạnh hơn 25%, hay ra tuyệt chiêu. Chỉ đổi một lần và không quay lại. Quái vật thường không đổi dạng. MAP-03 vẫn đúng ở trận boss. | unit, e2e |
| MAP-23 | Giảm chuyển động hay máy không có WebGL2: bản 2D cũng có đủ năm cấp, năm boss và dạng nửa máu, đứng yên. | e2e |
| MAP-24 | Mọi cấp và mọi boss nằm gọn trong khung hình ở máy tính và điện thoại, không che chiến binh của bé. Không máu me, không đáng sợ với trẻ nhỏ. | soát ảnh |
| MAP-25 | Không thêm thư viện, ảnh hay request; mã 3D của boss chỉ tải khi vào Brain Battle. | unit, e2e |
| MAP-26 | 15 vật phẩm, mỗi boss giữ ba món: 小4 Maple Leaf Sword, Sacred Wood Shield, Traveler's Coat; 小5 Wind Bow, Feather Hat, Wind Charm; 小6 Ice Spear, Crystal Shield, Snow Cloak; 中1 Thunder Hammer, Thunder Helmet, Lightning Charm; 中2 Fire Dragon Sword, Dragon Shield, Dragon Armor. Năm chỗ đeo: vũ khí, khiên, áo, mũ, bùa. | unit |
| MAP-27 | Thắng boss (dù mấy sao) thì nhận đúng một món bé chưa có của boss đó, theo thứ tự trên, không rút thăm. Đủ ba món thì đánh lại không nhận thêm. Thua, hòa hay chặng thường thì không có. Bé hạ boss từ trước khi có trang bị được nhận bù món đầu. | unit |
| MAP-28 | Trang bị chỉ cộng ở bản đồ và cộng ít: mặc đồ tốt nhất được đúng 15% sức đánh, 15% đỡ đòn, 15 máu, không món nào giảm chỉ số. Phần đánh và phần đỡ chỉ chạy khi bé vừa trả lời đúng câu trước, và tắt ngay khi trả lời sai (nên đòn phạt vì sai không được giảm). Phần lẻ được cộng dồn nên phần trăm đúng cả khi đòn nhỏ. Máu mất khi đỡ được bằng khiên lục giác giữ nguyên. Sao chỉ tính theo câu đúng. Mặc đủ đồ mà đoán bừa, dù bấm thật nhanh, thì **ở mọi chặng** thắng không quá 25% số trận, và tính chung được 2 sao (đi tiếp) không quá 3%, riêng từng chặng không quá 5%. Lỗi đã gặp: cộng ở mọi đòn thì bấm bừa nhanh thắng tới 41% (chặng 49). Quick Fight không được cộng gì. Trận lưu máu của bé theo phần trăm. | unit |
| MAP-29 | Vật phẩm và đồ đang đeo lưu ở `kl_map_<mã hồ sơ>` và trong bản tiến độ trên máy chủ (`map.items` 5 số 0–3, `map.worn`), không cần đổi cấu trúc cơ sở dữ liệu. Gộp hai máy: vật phẩm lấy số nhiều hơn, đồ đang đeo lấy bên vừa đổi. Không đeo được món chưa có hay sai chỗ. Trang cũ còn mở (chưa biết trang bị) gửi lên thì máy chủ giữ nguyên vật phẩm. | unit |
| MAP-30 | Trang bị hiện trên cả bốn chiến binh, bản 3D và 2D, ở màn chọn, trong trận và màn kết quả; bốn chiến binh dùng chung kho đồ. Vũ khí đổi hẳn màu và nguyên tố của chiêu chém thường (`steel`); chiêu có nguyên tố riêng giữ tên và nguyên tố, chỉ thêm phép của vũ khí; tuyệt chiêu giữ nguyên. Quick Fight cũng hiện như vậy nhưng không cộng sức. Mũ, vũ khí không bị cắt ở mép ảnh, kể cả lúc ăn mừng. | unit, e2e |
| MAP-31 | Thắng boss thì màn kết quả hiện vật phẩm vừa nhận; chỗ đeo đang trống thì đeo luôn, đang có món khác thì bé tự chọn. Khi có vật phẩm mới thì trang không tự cuộn xuống rương (STK-14), để bé thấy tên món. Bảng của boss cho biết đã có mấy trong ba món. | unit, e2e |
| MAP-32 | `/battle/gear` "My Gear": chiến binh đang mặc đồ, tổng phần cộng thêm, đủ 15 món. Món đã có thì đeo hay tháo bằng một nút; món thiếu nói rõ boss nào giữ, và mỗi lần thắng được món kế tiếp. Trên điện thoại, dải đồ đang đeo và phần cộng luôn ở trên màn khi cuộn. Vào từ bản đồ và màn kết quả. Chưa đăng nhập thì mời về trang đầu. | e2e |
| MAP-33 | `/admin` cho bố mẹ biết bé có mấy trên 15 vật phẩm; `/parents` nói vật phẩm được lưu. Không có mua bán, không rút thăm. | unit, e2e |
| MAP-34 | `/battle/gear` ở 390 và 360 px: không cuộn ngang, nút ít nhất 44px, axe không báo lỗi nặng, không request ra ngoài. | e2e |
| MAP-35 | Boss ra đòn thưa hơn quái vật thường nhưng mỗi đòn nặng: mất ít nhất 10 máu, và gấp ít nhất 1,5 lần chặng ngay trước nó. Lỗi đã gặp: boss 中2 mỗi đòn chỉ 4 máu, bé khá thắng gần như chắc chắn. MAP-03 và MAP-28 vẫn đúng ở trận boss. | unit |
| MAP-36 | "Boss power up!" không đè lên tên chiêu, lời báo "Incoming!" hay dòng combo, ở máy tính và điện thoại. Lỗi đã gặp: hiện cùng lúc với tên tuyệt chiêu nên không đọc được chữ nào. | e2e |
| MAP-37 | Ở bảng chặng bản 2D, đầu của mọi quái vật và boss nằm trọn trong khung hình. Lỗi đã gặp: từ 小6 trở lên và mọi boss bị cắt mất đầu. | e2e |
| MAP-38 | Bấm Back của trình duyệt giữa trận (bản đồ và Quick Fight) thì trận chưa mất: trang hỏi "Leave this fight?" với "Keep fighting" và "Leave". Đồng hồ vẫn chạy khi đang hỏi, để không dùng Back lấy thêm giờ. "Leave" về màn chọn của chính chế độ đó. Ở màn kết quả, Back cũng về màn chọn. Lỗi đã gặp: Back rời hẳn trang, mất trận đang đánh. Trận mở thẳng bằng link có `stage` hay `seed` thì Back như thường. | e2e |

## Quy ước cho test

- `/battle/map?stage=<1-55>&fighter=<ren|sora|yuki|tora>&seed=<số nguyên dương>`: vào thẳng chặng nếu chặng đã mở. Thêm `&view=2d` để dùng bản 2D.
- `btl-foe` có `data-rank` (0 là Quick Fight, 1–5 là vùng) và `data-rage` (`true` khi boss đổi dạng); `btl-3d` có `data-look` là cấp đang vẽ, thêm `r` khi đổi dạng.
- `data-testid`: `map-region-<1-5>`, `map-stage-<1-55>` (có `data-stars`, `data-state` là `done`, `current`, `open` hay `locked`), `map-panel`, `map-stars` (số sao ở màn kết quả), `gear-item-<mã món>` (có `data-state` là `worn`, `owned` hay `missing`), `gear-bonus`, `map-item` (vật phẩm vừa nhận). `btl-me` có `data-gear` là các món đang đeo.

## Bảo mật và dữ liệu cá nhân

Không biến môi trường hay thư viện mới. Dữ liệu mới của bé: số sao từng chặng, số chặng của trận đấu, vật phẩm và đồ đang đeo. Không có tên hay chữ của câu hỏi.

## Ngoài phạm vi

Mua vật phẩm bằng tiền hay xu, vùng 中3 trở lên, bản đồ cho hai người.

## Câu hỏi còn mở

Không có.
