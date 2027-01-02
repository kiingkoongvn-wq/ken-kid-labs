# Sự cố đã gặp và cách chặn lặp lại

Tổng kết từ PR #10 đến #23 (tháng 12/2026), lịch sử CI và ghi chú làm việc. Mỗi mục: chuyện gì xảy ra, nguyên nhân gốc,
và công cụ hay tiêu chí nào chặn nó bây giờ. Quy trình phát hành dùng skill `.claude/skills/phat-hanh-pr/SKILL.md`.

File này cũng là sổ bài học: skill `rut-kinh-nghiem` thêm mục mới mỗi khi có lỗi (chủ dự án báo sai, CI đỏ, review
CHƯA ĐẠT, lỗi trên trang thật). Đầu mỗi phiên Claude Code, hook `.claude/hooks/nhac-bai-hoc.mjs` in danh sách tiêu đề.

Quy ước (kiểm bằng `tests/unit/bai-hoc.test.js`, spec `specs/bai-hoc.md`):

- Mỗi bài một mục `## BH-NN: <tiêu đề ngắn>`, số tăng dần, không đánh lại số cũ, thêm bài mới ở cuối.
- Đủ 3 dòng **Chuyện gì**, **Nguyên nhân gốc**, **Chặn bằng**. Dòng **Chặn bằng** phải nêu mã tiêu chí có test thật
  (ví dụ `PFL-08`) hoặc đường dẫn file có thật; mã bịa thì test đỏ.
- Viết bằng lời của mình, không chép log; không ghi khóa, PIN, tên thật hay kết quả học thật của các bé.

## BH-01: CI e2e chạm giới hạn thời gian, PR bị hủy

- **Chuyện gì:** smoke test Playwright tăng từ khoảng 7 phút (PR #9–#11) lên gần 20 phút (PR #18–#23, khoảng 800 test
  trên desktop và điện thoại). Job "Build và test" có `timeout-minutes: 20` nên CI của PR #16 và #18 bị hủy giữa chừng,
  phải nâng lên 40 phút (commit 904e912).
- **Nguyên nhân gốc:** mọi e2e chạy trong một job trên máy CI 2 nhân (Playwright mặc định 1 worker), và mỗi tính năng
  thêm hàng chục test. Không có gì đo thời gian nên chỉ biết khi đã bị hủy.
- **Chặn bằng:** e2e tách 4 phần chạy song song, mỗi job `timeout-minutes` ≤ 30 (PFL-08); `npm run ci:thoi-gian` cảnh
  báo khi job dùng quá 70% giới hạn (PFL-09). Khi gần giới hạn: tăng số phần, không nâng timeout.
- **Lưu ý chi phí:** repo riêng tư trên GitHub Free có 2.000 phút CI mỗi tháng. Tách phần làm tổng số phút tăng nhẹ
  (mỗi phần tốn thêm khoảng 1,5 phút cài đặt), đổi lại chờ CI ngắn hơn nhiều.

## BH-02: Migration phải chạy trước khi merge

- **Chuyện gì:** migration 0007 (PR #14) và 0008 (PR #18) phải chạy tay trên Supabase. Cloudflare deploy ngay khi merge,
  nên nếu merge trước thì trang thật chạy code mới trên database cũ.
- **Nguyên nhân gốc:** deploy tự động theo `main`, còn migration là bước tay, không có gì nhắc hay chặn.
- **Chặn bằng:** `npm run preflight` cảnh báo mọi migration mới, chặn sửa/xóa migration đã chạy, kiểm tên và số liên
  tục (PFL-01..03). Check "Kiểm trước merge" (`pr-checklist.yml`) đỏ cho tới khi mô tả PR có dòng đã tick
  `- [x] Đã chạy migration NNNN trên Supabase` (PFL-03, PFL-11).

## BH-03: File cấu hình bị test khóa

- **Chuyện gì:** EXP-42 khóa hash của `.env.example` và `wrangler.jsonc`, PLT-02 giữ `vars` rỗng, STA-37 giữ danh sách
  biến và danh sách migration cố định. Khi thêm `SKIP_PIN` (PR #15) và migration 0008 (PR #18) phải sửa spec và test.
- **Nguyên nhân gốc:** các test bảo vệ "không đổi bề mặt dữ liệu" được viết bằng cách đóng băng nội dung file, nên mọi
  thay đổi hợp lệ cũng làm test đỏ, và dễ bị "sửa test cho xanh" thay vì sửa spec trước.
- **Chặn bằng:** preflight báo lỗi khi đổi `.env.example`/`wrangler.jsonc` kèm cách đúng (biến mới là Cloudflare Secret,
  ghi README) (PFL-04) và nhắc STA-37/EXP-42 khi thêm migration (PFL-05).

## BH-04: Chạy e2e trên máy báo lỗi giả

- **Chuyện gì:** Playwright đòi tải Chromium khác phiên bản; bản `.next/` cũ làm test đỏ dù code đúng.
- **Nguyên nhân gốc:** `npm run test:e2e` chạy trên `.next/` có sẵn và tải trình duyệt theo phiên bản của gói.
  Phải nhớ đặt `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off` và build lại trước.
- **Gặp lại 12/2026:** build lại khi server của lần chạy trước (cổng 4321) còn mở thì trang gọi file cũ đã mất và đỏ hàng loạt. Tắt server đó trước khi chạy lại.
- **Chặn bằng:** `npm run test:e2e:local` tự chọn Chromium, tự build lại khi bản build cũ hơn code, luôn `--trace off`
  (PFL-10).
- **Thêm 12/2026:** lệnh đó tự dừng khi cổng 4321 còn máy chủ của lượt trước (PFL-17).

## BH-05: Sticker lưu theo thiết bị

- **Chuyện gì:** yêu cầu ban đầu muốn sticker gắn với tài khoản của bé; PR #20 lưu trong `localStorage` (STK-04), nên đổi
  máy hay xóa dữ liệu trình duyệt là mất.
- **Nguyên nhân gốc:** lưu lên máy chủ cần migration và API mới; để PR nhỏ nên chọn lưu trên máy, nhưng phần lệch với
  yêu cầu chỉ ghi ở mục "Ngoài phạm vi" của spec, không nói rõ trong tóm tắt PR.
- **Chặn bằng:** đã sửa ở PR #29: sticker lưu trên Supabase (STK-15, STK-16, STK-17). Skill yêu cầu nói rõ với chủ dự án khi phạm vi PR khác yêu
  cầu ban đầu. Mẫu PR có mục "Thay đổi" để ghi điều này.

## BH-06: Luồng làm việc im lặng hoặc bị chặn

- **Chuyện gì:** một luồng cũ bị hệ thống an toàn từ chối mọi lượt nên phải mở luồng mới; luồng chạy lâu đôi khi im lặng
  trong lúc chờ CI 20 phút.
- **Nguyên nhân gốc:** CI chậm (mục 1) và không cập nhật tiến độ khi chờ.
- **Chặn bằng:** CI nhanh hơn (PFL-08); skill yêu cầu theo dõi PR và cập nhật checklist khi chờ CI.

## BH-07: Thẻ quyết định ghi nhận lệch ý chủ dự án

- **Chuyện gì:** một thẻ quyết định ghi lựa chọn "rương + sticker" trong khi chủ dự án muốn làm cả hai.
- **Nguyên nhân gốc:** lựa chọn trên thẻ và lời nhắn của chủ dự án khác nhau, và thẻ được coi là nguồn đúng.
- **Chặn bằng:** skill `.claude/skills/phat-hanh-pr/SKILL.md`: khi thẻ và lời nhắn khác nhau, làm theo lời nhắn và hỏi lại một câu. Chỉ merge khi chủ dự án nói
  rõ "merge".

## BH-08: Quy trình mỗi PR nhiều bước, dễ sót

- **Chuyện gì:** mỗi PR cần spec, test đỏ, review bảo mật, ảnh xem trước, ghi kết quả vào mô tả PR.
- **Nguyên nhân gốc:** các bước chỉ nằm trong `CLAUDE.md` dạng chữ, không có danh sách tick hay lệnh nào kiểm.
- **Chặn bằng:** mẫu PR `.github/pull_request_template.md` (PFL-12), preflight in agent review bắt buộc (PFL-06), skill
  `phat-hanh-pr` (PFL-13).
- **Thêm 12/2026:** check "Kiểm trước merge" đỏ khi mô tả PR thiếu dòng ĐẠT của agent bắt buộc (PFL-18).

## BH-09: Làm đúng liên tục mà không nhận sticker

- **Chuyện gì:** bé làm đúng 10 câu liền ở Science mức dễ và vừa nhưng không được rương nào (PR #29).
- **Nguyên nhân gốc:** spec rương chỉ cho câu khó (tầng 3–4), nên ở tầng dễ không bao giờ có phần thưởng; spec không có
  tiêu chí "bé chơi tầng dễ thì sao", và không ai thử từ góc nhìn của bé.
- **Chặn bằng:** STK-12, STK-13 (rương theo chuỗi đúng 5, 10, 15 ở mọi game). Spec phần thưởng mới phải có tiêu chí cho
  mọi tầng.

## BH-10: Test đếm cứng danh sách bài toán phải sửa mỗi lần thêm dạng mới

- **Chuyện gì:** thêm dạng toán 中2 (PR #26) làm đỏ các test đếm cứng số mẫu bài và thứ tự ưu tiên.
- **Nguyên nhân gốc:** test cũ đóng băng số lượng thay vì kiểm tính chất; dạng mới chèn giữa danh sách làm đổi thứ tự cũ.
- **Chặn bằng:** CHU-01 và luật trong `CLAUDE.md` (mục Ghi chú): dạng mới thêm vào CUỐI `TEMPLATES` và `PRIORITY_TEMPLATES`;
  test đếm cứng thì sửa spec trước, ghi "Sửa 12/2026", rồi mới sửa test.

## BH-11: Test giao diện lúc đỏ lúc xanh vì hoạt ảnh làm trang rung ngang

- **Chuyện gì:** RDG-26 đỏ trên CI của PR #34 dù PR đó không đụng trang Reading; chạy lặp trên máy thì thỉnh thoảng cũng đỏ.
- **Nguyên nhân gốc:** khung động viên phóng to 8% và đường cong còn lố thêm, nên có lúc rộng hơn màn hình điện thoại. Test chỉ đo ở một thời điểm
  tình cờ, nên lỗi thật trông như lỗi ngẫu nhiên.
- **Chặn bằng:** BST-14 tua từng 20 ms của hoạt ảnh và đo cuộn ngang ở nhiều bề rộng. Test lúc đỏ lúc xanh thì tìm nguyên nhân, không chỉ
  chạy lại.

## BH-12: Đường dẫn viết kiểu khác vượt được giới hạn đăng nhập

- **Chuyện gì:** `/%61dmin` (từ bản OpenNext mới) và `/_next/data/<BUILD_ID>/….json` (có từ trước) tới trang đăng nhập mà
  worker không đếm. Agent review phát hiện khi soát PR nâng thư viện; CI vẫn xanh.
- **Nguyên nhân gốc:** worker và OpenNext hiểu đường dẫn khác nhau. Test chỉ thử đường dẫn viết đúng và dùng Next.js giả.
- **Chặn bằng:** PRF-21 quy đường dẫn về route thật trước khi so; PRF-22 thử mọi cách viết trên bản build Cloudflare thật, nên lần
  nâng thư viện sau CI sẽ bắt được.

## BH-13: Phần thưởng chỉ được ghi sau khi máy chủ trả lời nên có thể mất

- **Chuyện gì:** review mùa 2 thấy bé làm xong Daily rồi đóng trang ngay thì mất xu, vì xu chờ máy chủ còn lượt chơi đã ghi xong.
  Đổi người chơi giữa chừng còn có thể gộp tiến độ của hai bé.
- **Nguyên nhân gốc:** test chỉ thử mạng nhanh và một bé; tiêu chí không nói gì về đóng trang sớm, mạng chậm, đổi người chơi.
- **Chặn bằng:** MHA-21 với ba test: máy chủ không trả lời, cộng nốt ở lần mở sau đúng một lần, và đổi sang bé khác.

## BH-14: Thẻ ghép cặp có câu đố đúng với hai con vật

- **Chuyện gì:** "Eats only meat" đúng với cả sư tử và đại bàng trên cùng bàn, bé ghép đúng kiến thức vẫn bị báo sai.
- **Nguyên nhân gốc:** tiêu chí chỉ đòi chữ trên thẻ không trùng nhau, không đòi mỗi thẻ chỉ hợp một con.
- **Chặn bằng:** MHA-19 thêm yêu cầu đó và cấm các đặc điểm chung đứng một mình; `content-checker` soát phần còn lại.

## BH-15: Chữ phản hồi đủ tương phản ở trang này nhưng mờ trong khung khác

- **Chuyện gì:** dòng "Not quite" của Câu Trùm dùng lại màu của game khác nhưng nằm trong khung sáng hơn nên khó đọc.
- **Nguyên nhân gốc:** nền trong suốt đổi màu theo khung chứa; test đo axe trước khi trả lời, không đo sau khi trả lời sai.
- **Chặn bằng:** MHA-21 đo axe cả sau khi trả lời sai. Màn mới có phản hồi thì đo ở cả hai trạng thái đúng và sai.

## BH-16: Hiệu ứng chỉ chạy ở đòn đầu tiên

- **Chuyện gì:** trong Brain Battle, từ đòn thứ hai trở đi số máu vẫn trừ nhưng nhân vật đứng yên, không có hiệu ứng.
- **Nguyên nhân gốc:** mã của mỗi đòn đếm từ hiệu ứng đang có, mà hiệu ứng bị xóa sau mỗi đòn nên mã luôn quay về 1 và
  hình không biết là đòn mới. Test chỉ xem đòn đầu tiên.
- **Chặn bằng:** BTL-19 và BTL-21 kiểm cả đòn thứ hai. Thứ gì lặp lại theo lượt thì test ít nhất hai lượt liên tiếp.

## BH-17: Test cảnh 3D lúc xanh lúc đỏ

- **Chuyện gì:** hai test e2e của cảnh 3D hết giờ hoặc thấy nhân vật đã về thế thủ, dù trang chạy đúng.
- **Nguyên nhân gốc:** máy chạy test vẽ WebGL bằng CPU nên khung lớn rất chậm; một test mở sáu cảnh 3D; đồng hồ giả của
  Playwright vẫn tự trôi nên đòn diễn xong trước khi test kịp xem.
- **Chặn bằng:** BTL-20 tách theo cỡ màn hình, BTL-21 dùng khung nhỏ và dừng hẳn đồng hồ (`freeze`). Test hoạt ảnh nào cần
  bắt đúng một thời điểm thì dừng đồng hồ trước khi bấm.
- **Gặp lại 12/2026:** MAP-30 xanh trên máy nhưng hết giờ trên CI vì `clock.runFor` vẽ mọi khung ở giữa. Xem cảnh 3D qua nhiều
  thời điểm thì dùng `clock.fastForward`: mỗi bước chỉ vẽ một khung.

## BH-18: Bản 2D không theo kịp bản 3D

- **Chuyện gì:** khiên lục giác bản 3D đúng thứ tự (đỡ rồi mới đánh trả), còn bản 2D vẽ khiên ở chỗ trống vì chiến binh đã lao đi.
- **Nguyên nhân gốc:** spec ghi "cả bản 3D và 2D" nhưng test chỉ đếm có khiên hay không, không kiểm thứ tự; lúc soi hình chỉ xem kỹ bản 3D.
- **Lỗi kèm theo:** luật CSS riêng cho nhịp đỡ bị luật chung cùng độ ưu tiên đứng sau ghi đè, nên lửa bị cắt giữa chừng.
- **Chặn bằng:** hai test BTL-25 riêng cho 2D và 3D, kiểm cả tư thế hai bên trước và sau nhịp đỡ. Tiêu chí ghi "cả hai bản" thì mỗi
  bản một test.

## BH-19: Hai lần gửi chồng nhau làm rơi kết quả chưa gửi

- **Chuyện gì:** review thấy khi mạng chập chờn, hàng đợi kết quả của Brain Battle có thể bỏ mất câu chưa gửi (chưa lên trang thật).
- **Nguyên nhân gốc:** gửi xong thì hàng đợi bỏ N mục đầu. Lần gửi thứ hai chạy chồng cũng bỏ N mục đầu, lúc đó đã là mục khác. Test
  chỉ có một lần gửi mỗi lúc.
- **Chặn bằng:** hàng đợi bỏ đúng những mục đã gửi; SAV-13 có test hai hàng đợi cùng khóa gửi chồng nhau và một mục thêm vào giữa chừng.
  Dữ liệu dùng chung giữa nhiều tab thì xóa theo mục, không theo số lượng hay vị trí.

## BH-20: Dùng lại kho câu của trò khác nhưng lựa chọn sai cũng đúng

- **Chuyện gì:** review thấy câu tiếng Anh của Brain Battle có hai đáp án đúng, như "gases that trap heat" có cả "greenhouse gases" và
  "water vapor" (chưa lên trang thật). Vài câu ví dụ tách khỏi bài thì cụt nghĩa ("This is evaporation.").
- **Nguyên nhân gốc:** kho câu gốc đúng trong bài đọc của nó. Khi ghép thành trắc nghiệm, từ khác cùng chủ đề thành lựa chọn sai mà chưa ai
  đọc từng cặp. Cùng loại với BH-14.
- **Chặn bằng:** bảng `NEAR`, `SKIP` trong `lib/game/language.ts`, BTL-26 kiểm các cặp đó qua 200 trận mỗi mức. Thêm từ mới vào Memory Match hay
  bảng từ STEM Reading thì `content-checker` đọc lại các cặp mới.

## BH-21: Trả lời sai mà quái vật đứng im, võ đài phóng to thu nhỏ trên điện thoại

- **Chuyện gì:** chủ dự án chơi trên điện thoại thấy khung hình lúc nhỏ lúc to, và thỉnh thoảng trả lời sai mà không bị đánh.
- **Nguyên nhân gốc:** cả hai đều làm đúng spec cũ. Võ đài cố ý thu lại khi hiện lời giải thích, và chiều cao tính theo `dvh` nên đổi khi
  thanh địa chỉ ẩn hiện. Quái vật "định bỏ qua" một phần số câu, bé không nhìn thấy điều đó nên tưởng là lỗi.
- **Chặn bằng:** BTL-30 đo khung võ đài ở mọi trạng thái, BTL-31 kiểm mọi câu ở mọi mức. Luật ngẫu nhiên mà bé không nhìn thấy thì không
  được làm phản hồi của trò khác nhau ở cùng một thao tác. Cỡ khung trong trận dùng `svh`, không dùng `dvh`.
- **Gặp lại 12/2026:** review thấy bố cục mới của Quái Vật và Memory lại tính theo `dvh` (chưa lên trang thật), vì luật chỉ là lời
  dặn. Giờ GDN-13 đỏ khi khung của các game này dùng `dvh` (Brain Battle do BTL-30 giữ).

## BH-22: Chữ báo chỉ ẩn nhờ animation nên không tự mất khi giảm chuyển động

- **Chuyện gì:** review thấy máy bật giảm chuyển động thì chữ "Boss power up!" nằm giữa võ đài tới hết trận (chưa lên trang thật).
- **Nguyên nhân gốc:** chữ biến mất nhờ khung hình cuối của animation, mà giảm chuyển động lại tắt animation. Test chỉ kiểm lúc chữ hiện.
- **Chặn bằng:** gỡ chữ bằng hẹn giờ; MAP-22 chạy với `reducedMotion: 'reduce'` và kiểm chữ đã mất. Thứ gì phải tự biến mất thì hẹn giờ gỡ
  khỏi trang, animation chỉ để cho đẹp.

## BH-23: Đo cân bằng ở vài chặng và một nhịp chơi rồi kết luận cho mọi chặng

- **Chuyện gì:** review thấy mặc đủ trang bị mà bấm bừa thật nhanh vẫn thắng tới 41% (chưa lên trang thật), dù test "không quá 25%" xanh.
- **Nguyên nhân gốc:** test chỉ thử năm chặng với nhịp 2–10 giây; bấm nhanh thì đòn mạnh hơn nên được lợi nhất lại không được thử.
- **Chặn bằng:** phần cộng chỉ chạy sau một câu đúng; MAP-28 chạy đủ 55 chặng ở cả nhịp nhanh và chậm. Luật có lợi cho bé thì thử cách chơi
  lợi dụng nó nhiều nhất, ở mọi tầng.

## BH-24: Hình cao hơn trước bị cắt ở khung nhỏ dùng chung

- **Chuyện gì:** review thấy mũ và vũ khí bị xén mép trên khi chiến binh ăn mừng (chưa lên trang thật).
- **Nguyên nhân gốc:** ảnh xem trước chỉ chụp tư thế đứng yên; khung tranh 3D có máy quay cố định theo nhân vật không đội mũ.
- **Chặn bằng:** MAP-30 đo hàng điểm ảnh trên cùng trong nhiều khung hình lúc ăn mừng. Thêm đồ lên nhân vật thì xem đủ các tư thế.

  Bản 2D cũng từng cắt đầu quái vật ở bảng chặng: MAP-37 đo mọi cấp và năm boss.

## BH-25: Hai dòng chữ cùng hiện một lúc ở cùng một chỗ

- **Chuyện gì:** chơi thử trên bản sao thấy "Boss power up!" đè lên tên tuyệt chiêu, không đọc được chữ nào (đã lên trang thật).
- **Nguyên nhân gốc:** chữ của boss gắn vào lúc máu xuống nửa, đúng lúc đòn vừa đánh cũng đang hiện tên. Test chỉ kiểm chữ có hiện.
- **Chặn bằng:** MAP-36 đo khung chữ so với mọi dòng chữ khác của võ đài. Thêm chữ mới lên võ đài thì xét lúc nó hiện cùng những chữ đang có.

## BH-26: Nút Back của trình duyệt làm mất trận đang đánh

- **Chuyện gì:** đang đấu mà bấm hay vuốt Back thì rời hẳn trang, mất trận (đã lên trang thật).
- **Nguyên nhân gốc:** bản đồ, trận đấu và kết quả là các màn trong cùng một địa chỉ, trình duyệt không biết. Test chỉ đi bằng nút trong trang.
- **Còn sót, 27/12:** bấm Esc rồi Back ngay thì vẫn mất trận: trình duyệt tự đóng hộp hỏi trước, trang biết sau (MAP-38 lúc đỏ lúc xanh trên CI, là lỗi thật).
- **Chặn bằng:** MAP-39 cho Esc và Back trong cùng một nhịp. MAP-38 thử Back giữa trận, lúc vừa K.O. (bản sửa đầu tiên bỏ sót, review thấy), bấm dồn hai lần và ở màn kết quả. Màn nào bé có thể mất công đang làm thì phải thử cả nút Back.

## BH-27: Vùng sau dễ hơn vùng trước, boss đánh nhẹ hơn quái vật đầu game

- **Chuyện gì:** chơi thử thấy Khoa học 中1 hỏi "rễ cây hút gì", dễ hơn 小6, và boss 中2 mỗi đòn chỉ mất 4 máu (đã lên trang thật).
- **Nguyên nhân gốc:** ghép hai kho câu có thang mức khác nhau mà không đọc cạnh nhau; sức đánh chia đều theo số câu nên trận dài thì đòn nhỏ.
- **Chặn bằng:** MAP-07 khóa tầng câu của từng chặng, MAP-35 khóa sức đánh của boss. Ghép kho câu mới thì đọc mẫu ở chỗ nối hai vùng.

## BH-28: Gửi nhiều mã PIN cùng lúc thì thử được nhiều hơn 5 mã

- **Chuyện gì:** review bảo mật gửi 10 mã song song vào trang bố mẹ và thử được 50 mã trước khi bị khóa (chưa lên trang thật).
- **Nguyên nhân gốc:** đọc số lần sai, kiểm mã, rồi mới ghi số mới; các lượt chạy cùng lúc đều đọc cùng một số. Test chỉ thử lần lượt.
- **Chặn bằng:** GGL-12 giữ chỗ lượt thử trước khi kiểm mã và thử 10 mã song song. Bộ đếm giới hạn nào cũng phải ghi có điều kiện trước, kiểm sau.

## BH-29: Thêm đường dẫn vào test giới hạn đăng nhập mà quên cấu hình của nó

- **Chuyện gì:** `/bo-me` được thêm vào test trên bản build Cloudflare nhưng worker thử không có biến Google nên trả 404, CI sẽ đỏ (review thấy trước khi mở PR).
- **Nguyên nhân gốc:** sửa danh sách trong test mà không chạy `npm run cf:build` và `npm run test:cf` trên máy.
- **Chặn bằng:** `tests/cf/rate-limit.test.js` có đủ biến giả và kiểm cả lượt GET quay về từ Google (GGL-15). Đổi file trong `tests/cf/` thì chạy bộ đó trước khi mở PR.
- **Thêm 12/2026:** mọi API phải khai báo ở `tests/helpers/api.js`; khai báo `login` mà worker không đếm thì đỏ (API-01, API-02).

## BH-30: Mở cho người lạ mà chưa giới hạn lượng ghi

- **Chuyện gì:** bản đầu mở đăng nhập cho mọi Gmail để người lạ ghi kết quả không giới hạn, đủ làm đầy cơ sở dữ liệu (review thấy, chưa lên trang thật).
- **Nguyên nhân gốc:** các đường ghi trước giờ dựa vào việc chỉ người trong nhà vào được; đổi ai được vào mà không xem lại những chỗ dựa vào điều đó.
- **Chặn bằng:** GGL-29 đếm và chặn ngay trong cơ sở dữ liệu, GGL-25 và GGL-30 lo chỗ trống và xóa dữ liệu. Nới quyền vào thì soát lại mọi đường ghi và mọi trần số lượng.
- **Thêm 12/2026:** API ghi dữ liệu phải khai báo trần lượng ghi và test gửi cùng lúc (API-03).

## BH-31: Nút đi tiếp bị đẩy khỏi màn hình khi nội dung phía trên dài ra

- **Chuyện gì:** review thấy mở rương, trả lời sai hay giải xong thì nút Next hoặc lời chúc mừng nằm dưới mép màn hình, có chỗ nút bị
  bóp còn 28 px (chưa lên trang thật).
- **Nguyên nhân gốc:** test bố cục chỉ đo lúc câu hỏi vừa hiện. Phần chờ mở rương và phần đã mở cao khác nhau mà không ai cuộn lại.
- **Chặn bằng:** GDN-12 đo sau khi mở rương, trả lời sai, giải xong ở bốn cỡ máy; GDN-08 đo cả chiều cao nút. Màn nào đổi chiều cao sau
  thao tác của bé thì đo ở trạng thái cuối.

## BH-32: Client ID dán vào Cloudflare dính xuống dòng, Google báo không tìm thấy ứng dụng

- **Chuyện gì:** bật đăng nhập Google xong, người dùng gặp "Lỗi 401: invalid_client" trên trang thật.
- **Nguyên nhân gốc:** Secret giữ nguyên dấu xuống dòng khi dán; code đưa thẳng vào URL. Sau khi cài chỉ kiểm trang chuyển hướng (303), không đọc giá trị `client_id` trong đó.
- **Chặn bằng:** GGL-31 bỏ ký tự thừa. Cài Secret xong thì đọc lại giá trị công khai nó sinh ra, không chỉ nhìn mã trạng thái.
- **Thêm 12/2026:** mọi biến đọc qua `lib/server/env.ts`, đọc thẳng `env.X` là đỏ (API-09).

## BH-33: Tên tự đặt dài làm tràn màn hình điện thoại

- **Chuyện gì:** tên nhân vật 20 ký tự liền làm rương sticker và khung "joins you!" tràn ngang ở 360 px (soát giao diện thấy, chưa lên trang thật).
- **Nguyên nhân gốc:** các khung đó trước giờ chỉ chứa tên ngắn cố định trong code; đổi sang chữ do người dùng nhập mà chỉ thử tên ngắn.
- **Chặn bằng:** ICO-17 thử tên 20 chữ W ở 360 px. Chỗ nào chuyển từ chữ cố định sang chữ tự nhập thì thử chữ dài nhất, không khoảng trắng.
- **Thêm 12/2026:** PHA-04 mở mọi trang với tên dài nhất.

## BH-34: Câu trả lời sát giờ bị mất ở đấu 2 người

- **Chuyện gì:** bé bấm lúc còn 1 giây thì câu đã đóng, màn hình vẫn ghi đang chờ bạn; khác mức thì một bé còn đồng hồ mà câu không được tính (soát thấy, chưa lên trang thật).
- **Nguyên nhân gốc:** cửa sổ ân hạn đặt ở chỗ nhận nhưng câu lại đóng đúng giờ; phía máy bé không xem kết quả POST; test chỉ thử hai bé cùng mức, trả lời đúng giờ.
- **Chặn bằng:** DAU-01, DAU-04 thử câu trả lời ở giờ + 0,3 giây và hai mức khác nhau. Trò nhiều máy thì thử cả lúc mạng trễ và lúc hai bên khác cấu hình.

## BH-35: Cột địa chỉ IP bị ép còn 35 px trên điện thoại

- **Chuyện gì:** soát giao diện thấy bảng nhật ký ở `/admin` làm địa chỉ IP vỡ thành nhiều dòng ở 360 px, khung cuộn không vào được bằng bàn phím (chưa lên trang thật).
- **Nguyên nhân gốc:** cho chữ xuống dòng ở bất kỳ đâu cùng với độ rộng tối thiểu của cột bên cạnh. Chỉ đo trang có cuộn ngang hay không, không xem ảnh trước khi gửi review.
- **Chặn bằng:** AUD-08 đòi cột IP có độ rộng tối thiểu và khung cuộn có tên, có `tabindex`. Bảng mới thì thử bằng giá trị dài nhất (IPv6) và nhìn ảnh ở 360 px.

## BH-36: Nút đi tiếp chỉ được đo ở một trạng thái

- **Chuyện gì:** toán tiểu học trả lời đúng mà có khung động viên thì nút Next tụt khỏi màn hình điện thoại (soát giao diện thấy, chưa lên trang thật).
- **Nguyên nhân gốc:** lặp lại BH-31. Trang chỉ cuộn một lần lúc bé trả lời, còn khung động viên do component cha chèn vào sau một nhịp; test chỉ đo sau câu sai.
- **Chặn bằng:** LVL-07 đo nút Next sau câu sai, "Comeback!" và chuỗi 3 ở 360×640 và 390×844. Màn chơi mới thì đo cả hai nhánh đúng và sai, có đủ khung động viên.
- **Thêm 12/2026:** PHA-02 bấm ngẫu nhiên ở mọi trang và đo nút đi tiếp sau từng lần bấm.

## BH-37: Chỉ soi màn hình lúc đứng yên và lúc còn trống

- **Chuyện gì:** soát giao diện Code Quest mới thấy khi robot đang chạy thì khung lệnh dài không vào được bằng bàn phím, và
  trên điện thoại nhỏ khung lệnh bị hàng nút che khi đã ghép nhiều khối. Gợi ý một màn cũng chỉ sai hướng (chưa lên trang thật).
- **Nguyên nhân gốc:** test truy cập và bố cục chỉ đo lúc màn vừa mở; gợi ý viết tay mà không đi thử từng bước theo lời giải.
- **Chặn bằng:** RBT-20 đo khung lệnh và khối đang chạy ở mọi cỡ màn hình sau khi ghép khối, RBT-19 chạy axe cả lúc robot đang đi.
  Màn có nhiều trạng thái (đang chạy, thắng, thua) thì soi từng trạng thái; gợi ý thì làm theo đúng từng chữ trước khi giao.

## BH-38: Luật chơi chỉ nằm trong spec, bé không được biết

- **Chuyện gì:** Logic Lab thám tử dựa vào luật "mỗi bạn một thứ khác nhau" nhưng màn hình không nói. Bé không biết luật thì 11 vụ có
  nhiều đáp án. Bàn phím cũng mất chỗ đứng sau khi chỉ nhầm. Các lần soát trước khi mở pull request bắt được.
- **Nguyên nhân gốc:** test chứng minh lời giải bằng luật có sẵn trong đầu người viết; test bàn phím tự đặt focus nên không thấy focus rơi.
- **Chặn bằng:** DET-20 (luật luôn hiện ở cả hai màn) và DET-18 (kiểm focus đang ở đâu sau mỗi lần nút vừa bấm biến mất).
  Game suy luận mới thì liệt kê mọi luật bộ giải dùng và kiểm từng luật có trên màn hình.

## BH-39: Test bấm trước khi trang sẵn sàng, đỏ lúc có lúc không

- **Chuyện gì:** test "thua trận" của SND-05 xanh khi chạy riêng, đỏ khi chạy cả bộ. Sau đó cả trăm test đỏ cùng lúc vì máy chủ thử
  của lượt trước còn chạy ở cổng 4321 trong khi `.next` đã build lại (chưa lên trang thật).
- **Nguyên nhân gốc:** test tua đồng hồ giả trước khi câu hỏi hiện, nên cú bấm rơi vào 0,3 giây chống bấm nhầm và bị bỏ qua. Lượt e2e
  chạy nền không tắt máy chủ con khi xong, còn Playwright dùng lại máy chủ đang mở.
- **Chặn bằng:** `strike()` trong `tests/e2e/am-thanh.spec.js` chờ câu hiện rồi mới tua, và SND-05..07 được chạy lặp 4 lần. Đỏ hàng loạt ở
  chỗ không sửa thì xem trước có `next-server` cũ nào do mình mở còn chạy không.

## BH-40: Sửa lỗi gửi mã PIN cùng lúc ở trang bố mẹ nhưng bỏ sót đăng nhập của bé

- **Chuyện gì:** gửi 12 mã PIN của bé cùng lúc thì cả 12 mã đều được kiểm, dù giới hạn là 5. Trang thật đăng nhập bằng Google nên bé không
  nhập PIN, chưa ai bị ảnh hưởng. Cùng lỗi với BH-28.
- **Nguyên nhân gốc:** BH-28 chỉ sửa đúng chỗ review thấy, không tìm bộ đếm khác viết cùng kiểu. Lời dặn "bộ đếm nào cũng phải ghi trước, kiểm
  sau" không có gì kiểm.
- **Chặn bằng:** một hàm dùng chung `lib/server/pin-try.ts`; PRF-23 gửi 12 mã song song nhiều đợt; BHC-11 đỏ khi có chỗ khác tự đếm. Sửa lỗi xong
  thì tìm mọi chỗ viết cùng kiểu trước khi đóng việc.

## BH-41: Làm luôn một việc nhiều PR khi chưa có kế hoạch được duyệt

- **Chuyện gì:** chủ dự án nhắn làm theo các đề xuất, Claude bắt tay làm ngay phần test, bài học và agent phá thử. Chủ dự án phải hỏi vì sao
  không xác nhận yêu cầu và kế hoạch trước, và việc phải dừng giữa chừng.
- **Nguyên nhân gốc:** coi lời giao việc là đã duyệt, trong khi phần lớn việc chưa có kế hoạch nào. Quy trình trong repo chỉ bắt chờ ở bước merge.
- **Chặn bằng:** KHD-05 (hook không cho sửa code khi nhánh chưa ghi kế hoạch) và KHD-01, KHD-02 (check "Kiểm trước merge" đỏ). Hai lớp này chỉ
  chống quên; chủ dự án vẫn là người duyệt thật.

## BH-42: Luật nhận ra việc lớn chỉ đếm file mới, đổi tên file thì lọt

- **Chuyện gì:** review thấy PR chuyển một file thành trang mới mà vẫn được ghi là "Việc nhỏ" (chưa lên trang thật).
- **Nguyên nhân gốc:** luật chỉ xét trạng thái "thêm" của git; đổi tên và xóa là trạng thái khác. Test chỉ thử file mới.
- **Chặn bằng:** KHD-02 thử cả đổi tên và xóa. Luật nào đọc diff thì thử đủ bốn trạng thái: thêm, sửa, xóa, đổi tên.

## BH-43: Ghi "giống Supabase" mà chưa xem bản thật

- **Chuyện gì:** sân tập dùng Postgres 16 và chú thích là cùng bản với Supabase; bản thật là 17 (review thấy, chưa merge).
- **Nguyên nhân gốc:** chép số phiên bản theo trí nhớ. Test nhận mọi số nên không bắt được.
- **Chặn bằng:** HTH-03 khóa đúng bản 17 và ghi ngày đã xem. Câu nào nói "giống trang thật" thì ghi giá trị đã đọc được và đọc ở đâu.

## BH-44: Suy ra K.O. bằng giới hạn giờ ngắn nhất, câu giờ dài hơn bị tính sai oan

- **Chuyện gì:** để bỏ câu bé bị K.O. chưa kịp trả lời, code coi mọi câu trên 15 giây là hết giờ; câu 20–35 giây bị tính sai (review thấy, chưa merge).
- **Nguyên nhân gốc:** kiểm đúng "mọi giới hạn đều từ 15 giây" rồi dùng luôn chiều ngược lại. Test chỉ thử hai bên mốc 15 giây.
- **Chặn bằng:** SKL-11 thử K.O. ở giữa hai mốc giờ (16500 và 29999 ms). Luật suy từ một ngưỡng thì thử cả giá trị của loại có ngưỡng khác.

## BH-45: Hai màn không trò nào đo tới: khởi động 百ます và PIN 6 số

- **Chuyện gì:** trên điện thoại 360 × 640, nút "Next square" của phần khởi động nằm dưới mép màn hình, và nhập PIN 6 số thì trang cuộn ngang (đang có trên trang thật, bộ bấm loạn tìm ra).
- **Nguyên nhân gốc:** test bố cục liệt kê tay từng màn. Phần khởi động chỉ đo có chia cột hay không; PIN chỉ thử 4 số.
- **Cùng lượt đó:** khung động viên đẩy nút Next khỏi màn nhỏ ở Science, Math gõ phím và Daily, lặp lại BH-36: bản sửa trước chỉ sửa bài chọn đáp án của Math. Sửa một trò thì tìm mọi trò có cùng khung. Nay năm trò dùng chung `components/useKeepInView.ts`, test GDN-15 chạy cả năm.
- **Chặn bằng:** GDN-14, PRF-24, và PHA-01..05 đi qua mọi trang trong `app/`, trang mới tự bị đòi thêm vào danh sách.

## BH-46: Đổi cách đọc khóa thì mã rỗng lại vào được

- **Chuyện gì:** review thấy bản sửa mới bỏ khoảng trắng khi so mã gia đình nhưng đo độ dài trên giá trị gốc, nên Secret chỉ có dấu cách thì mã rỗng vào được (chưa merge). Check kết quả review cũng nhận "ĐẠT một phần".
- **Nguyên nhân gốc:** sửa một nửa của một cặp kiểm và so; test chỉ thử giá trị tốt. Bộ kiểm chữ tự do chỉ thử vài câu sai dễ thấy.
- **Chặn bằng:** API-09 thử mã rỗng và quá ngắn, PFL-18 thử các câu nửa vời và xuống dòng kiểu Windows của web GitHub. Làm sạch dữ liệu thì làm trước mọi bước kiểm, rồi chỉ dùng giá trị đã sạch.

## BH-47: Đo bố cục đúng một bộ phông, máy khác chữ rộng hơn là cuộn ngang

- **Chuyện gì:** nút vào phòng đấu 2 người với tên dài vừa khít trên máy viết code, trên CI thì trang cuộn ngang 6 px (CI bắt được, chưa merge).
- **Nguyên nhân gốc:** chữ người dùng đặt không được phép xuống dòng giữa từ, chỉ vừa nhờ bề rộng của phông.
- **Chặn bằng:** PHA-06 ép phông rộng hơn rồi đo. Chỗ hiện tên do người dùng đặt thì cho xuống dòng hoặc cắt bớt, không trông vào phông.

## BH-48: Cuộn hẹn giờ chạy sau khi bé đã bấm tiếp, kéo mất robot

- **Chuyện gì:** nút Next được cuộn vào màn sau 150 và 450 ms; bấm Step ngay thì lượt cuộn sau kéo robot khỏi màn (CI đỏ lúc được lúc không, chưa merge).
- **Nguyên nhân gốc:** việc hẹn giờ thay đổi màn hình mà không hủy khi người dùng đã làm việc khác. Test cũ tình cờ nhanh hay chậm nên không ổn định.
- **Chặn bằng:** GDN-16 bấm ngay rồi chờ qua mốc hẹn giờ. Việc gì tự cuộn hay tự chuyển tiêu điểm theo giờ thì hủy khi có thao tác.

## BH-49: Mỗi lần chỉ vá đúng chỗ hỏng, còn chỗ giống nó thì bỏ quên

- **Chuyện gì:** lượt phá thử đầu tiên tìm ra 10 lỗi trên bản mà mọi test đều xanh. Nặng nhất: hai tab, tab kia đổi sang bé khác, thì sticker
  và tiến độ Quái Vật của bé này ghi sang bé kia.
- **Nguyên nhân gốc:** bản vá cũ chỉ sửa một chỗ. SAV-12 chặn ghi nhầm bé ở hai API, còn hai API khác không ai soát. BTL-17 chặn bấm đúp ở
  Brain Battle, các trò khác thì không. Test cũng chỉ thử một tab, một máy, đồng hồ đúng và luôn có mạng.
- **Chặn bằng:** SLP-01..10 (`specs/sua-loi-pha-thu.md`), ba agent phá thử và skill `pha-thu`. Khi vá: tìm mọi chỗ cùng kiểu trước khi coi là xong,
  và thử ít nhất hai tab, mất mạng, qua nửa đêm **và cả ngày hôm sau** với phần có lưu dữ liệu. Bản vá SLP-02 đầu tiên chỉ giữ chuỗi trong ngày,
  hôm sau vẫn mất. Đổi một thành phần dùng chung (như lưới đáp án) hay một trường gửi lên máy chủ thì chạy test e2e của mọi trò dùng nó, không chỉ test mới.
- **Cập nhật:** đổi nút Start của Daily sang chờ máy chủ mà không chạy e2e của file khác cũng bấm Start (`am-thanh`), CI đỏ. Đổi cách một nút phản hồi thì tìm mọi test bấm nút đó (`grep` trong `tests/e2e/`) và chạy hết.
