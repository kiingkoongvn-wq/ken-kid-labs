import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Dành cho bố mẹ · Kids Lab' };

// HUB-02, HUB-05, HUB-09, HUB-12, QVT-21: trang tiếng Việt cho bố mẹ, nói rõ ghi gì, không ghi gì, giữ bao lâu và cách xóa.
export default function Parents() {
  return (
    <main lang="vi" className="mx-auto flex max-w-2xl flex-col gap-5 px-5 py-8 leading-relaxed">
      <a href="/" className="self-start text-lg font-extrabold text-sun">
        ← Kids Lab
      </a>
      <h1 className="text-3xl font-extrabold">Dành cho bố mẹ</h1>
      <p>
        Kids Lab là nơi các bé trong nhà luyện tính nhẩm và toán 中1 theo cách học ở Nhật: khởi động 百ます計算, xem 例題 (bài mẫu), rồi làm 類題
        (bài cùng dạng) từng bước. Hệ thống nhận ra lỗi hay gặp (quên đổi dấu khi 移項, nhầm (−3)² với −3²…) và hẹn ngày ôn lại dạng bài đó sau 1,
        3, 7, 14, 30 ngày.
      </p>

      <section>
        <h2 className="text-xl font-extrabold text-sun">Ghi những gì</h2>
        <ul className="list-disc pl-6">
          <li>Hồ sơ do bố mẹ tạo: biệt danh, lớp, màu, PIN (PIN chỉ lưu dạng đã băm, không ai đọc lại được).</li>
          <li>
            Mỗi bài làm: dạng bài, mức độ (số từ 1 đến 5: tầng Expert của Science Quiz, Logic Lab và Code Quest ghi là 4, tầng 5 “Chuyên gia” của Science Quiz ghi là 5, mức B3 của STEM Reading ghi là 3), câu trả lời, đúng hay sai, mã lỗi, thời gian làm, có dùng thẻ gợi ý hay không. Đây là kết quả học dùng để lên lịch ôn và phân tích
            sau này.
          </li>
          <li>Lịch ôn của từng dạng bài (mức nhớ và ngày ôn tiếp theo).</li>
          <li>
            Mỗi ván Memory Match (lật thẻ tìm cặp): chủ đề, tầng, số cặp, số lượt, số sao, thời gian chơi và đạt hay chưa; không ghi chữ nào của
            thẻ hay chữ do bé nhập. Còn tầng hiện tại của từng chủ đề chỉ lưu trên máy của bé, không gửi lên máy chủ.
          </li>
          <li>
            Mỗi câu Science Quiz (câu hỏi khoa học bằng tiếng Anh): chủ đề, tầng, vị trí câu trong danh sách, lựa chọn bé đã chọn, đúng hay sai,
            thời gian trả lời và có dùng 50:50 hay thẻ gợi ý không (có cả tầng Expert); không ghi chữ nào của câu hỏi hay chữ do bé nhập.
          </li>
          <li>
            Daily Challenge (5 câu mỗi ngày, thêm một Câu Trùm nếu bé muốn): bé chơi một lần mỗi ngày và hệ thống ghi 5 kết quả mỗi ngày (6 nếu có Câu Trùm), mỗi kết quả gồm loại câu, đáp án dạng số, đúng
            hay sai và thời gian; không ghi chữ nào do bé nhập tự do.
          </li>
          <li>
            Mỗi câu đố Logic Lab (lưới suy luận bằng tiếng Anh, có tầng Expert): tầng, số lần kiểm tra, có dùng gợi ý hay không, đúng hay đã xem đáp án và thời
            gian làm; không ghi chữ nào của câu đố hay chữ do bé nhập.
          </li>
          <li>
            Mỗi câu Code Quest (dự đoán robot đi đâu, có tầng Expert): tầng, ô bé chọn, thứ tự câu trong phiên, đúng hay sai và thời gian trả lời; không ghi chữ
            nào của chương trình hay chữ do bé nhập.
          </li>
          <li>
            Còn tầng đã mở và số sao của Logic Lab và Code Quest chỉ lưu trên máy của bé, không gửi lên máy chủ. Xóa dữ liệu trình duyệt thì
            các thông tin này mất.
          </li>
          <li>
            Mỗi đoạn văn STEM Reading (đọc hiểu khoa học bằng tiếng Anh) ghi bốn kết quả, mỗi câu một kết quả: chủ đề, mức B1, B2 hoặc B3, loại câu,
            vị trí đoạn và câu, lựa chọn bé đã chọn, đúng hay sai và thời gian trả lời; không ghi chữ nào do bé nhập và không ghi nội dung đoạn văn.
          </li>
          <li>
            Còn mức đã mở, số sao và danh sách đoạn đã đọc của STEM Reading chỉ lưu trên máy của bé, không gửi lên máy chủ. Xóa dữ liệu trình
            duyệt thì các thông tin này mất và bé có thể gặp lại đoạn đã đọc.
          </li>
          <li>
            Kids Lab tự gợi ý tầng Science Quiz hợp sức bé: tính từ các kết quả đã ghi ở trên (nhiều nhất 1000 câu gần đây), không ghi thêm dữ liệu nào.
            Còn tầng đã mở và sao của Science Quiz, thông báo mở khóa đã xem ở sảnh, chuỗi ngày và kỷ lục của Daily Challenge chỉ lưu trên máy của bé, không gửi lên máy chủ. Xóa dữ liệu
            trình duyệt thì các thông tin này mất.
          </li>
          <li>
            Quái Vật Tiếng Việt (game chính tả tiếng Việt) lưu trên máy của bé và trên máy chủ Kids Lab: tên dũng sĩ bé tự đặt (biệt danh),
            màu khăn, số sao, xu (có cả xu thưởng từ Daily Challenge), Thẻ Quái Vật, các chữ bé vừa trượt để ôn lại, và từng câu trả lời (mã câu, đúng hay sai, thời gian làm).
            Sticker bé mở được trong rương cũng được lưu trên máy chủ, nên đổi máy vẫn còn.
          </li>
          <li>
            Brain Battle (đối kháng với máy bằng câu hỏi Toán và Khoa học): số trận thắng, thua, hòa và chuỗi thắng chỉ lưu trên máy của bé. Kids Lab
            không gửi câu trả lời trong trận lên máy chủ, nên trận đấu chưa hiện trong biểu đồ tiến bộ.
          </li>
          <li>
            Biểu đồ tiến bộ theo ngày (số câu, tỉ lệ đúng, điểm, chuỗi ngày chơi) được tính từ chính các kết quả đã ghi ở trên, không ghi thêm
            dữ liệu nào. Bố mẹ xem biểu đồ của từng bé ở trang quản lý sau khi đăng nhập.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="text-xl font-extrabold text-sun">Không ghi</h2>
        <p>
          Kids Lab không ghi IP, không ghi thông tin trình duyệt hay thiết bị, không email, không ngày sinh, không ảnh. Không có quảng cáo, không
          gửi dữ liệu cho bên thứ ba, không có liên kết ra trang ngoài trong phần của bé. Kỷ lục 百ます và tiến độ tầng bài chỉ lưu trên máy của bé.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-extrabold text-sun">Giữ bao lâu và cách xóa</h2>
        <p>
          Kết quả được giữ tới khi bố mẹ xóa hồ sơ. Vào <a href="/admin" className="underline">trang quản lý</a>, đăng nhập bằng mật khẩu quản
          trị, bấm “Xóa hồ sơ và kết quả”: hồ sơ, mọi kết quả và lịch ôn của bé đó bị xóa hẳn khỏi cơ sở dữ liệu. Ở đó bố mẹ cũng đổi PIN và mở
          khóa khi bé nhập sai PIN 5 lần.
        </p>
        <p className="mt-2">
          Xóa hồ sơ cũng xóa tiến độ Quái Vật Tiếng Việt và sticker của bé trên máy chủ. Bản sao trên máy của bé (và các dữ liệu chỉ lưu trên
          máy như tầng đã mở) không bị xóa theo hồ sơ: muốn xóa thì xóa dữ liệu trình duyệt của trang này trên máy đó.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-extrabold text-sun">An toàn</h2>
        <p>
          Bé cần mã gia đình (nhập một lần trên mỗi máy) và PIN của mình. Sai PIN 5 lần thì hồ sơ khóa 15 phút. Dữ liệu nằm trong một cơ sở dữ
          liệu riêng, chỉ máy chủ của Kids Lab đọc được.
        </p>
      </section>
    </main>
  );
}
