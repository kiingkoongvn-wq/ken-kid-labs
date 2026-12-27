import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Quyền riêng tư · Privacy · Kids Lab' };

// GGL-27: ai có Gmail cũng đăng nhập được nên trang này nói rõ ghi gì, ai xem được và cách xóa, bằng hai thứ tiếng.
export default function Privacy() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-5 py-8 leading-relaxed">
      <a href="/" className="self-start py-2 text-lg font-extrabold text-sun">
        ← Kids Lab
      </a>
      <section lang="vi" className="flex flex-col gap-3">
        <h1 className="text-3xl font-extrabold">Quyền riêng tư</h1>
        <p>Kids Lab là trang luyện toán và trí nhớ cho trẻ, do một gia đình tự làm và quản lý. Không có quảng cáo, không bán hay chia sẻ dữ liệu.</p>
        <p>
          <strong>Ghi:</strong> biệt danh, lớp, level từng trò, màu của bé, mã PIN bố mẹ và của bé (chỉ lưu dạng đã băm), kết quả bài làm, tiến độ các trò chơi, một mã ngẫu nhiên cho mỗi máy, số dòng đã ghi mỗi ngày và kết quả các trận đấu 2 người. Đừng dùng họ tên thật làm biệt danh.
        </p>
        <p>
          <strong>Đăng nhập Google:</strong> chỉ hỏi địa chỉ email. Kids Lab không lưu email, tên hay ảnh; chỉ lưu một dấu mã hóa để lần sau nhận ra đúng nhà.
        </p>
        <p>
          <strong>Không ghi:</strong> IP, thông tin thiết bị, ngày sinh, ảnh.
        </p>
        <p>
          <strong>Ai xem được:</strong> nhà của bạn, và người quản lý Kids Lab (xem được hồ sơ và kết quả của mọi nhà). Khi bé đấu 2 người hay đứng trên bảng xếp hạng, bé nhà khác chỉ thấy một biệt hiệu do máy đặt, số trận thắng và chiến binh, không thấy biệt danh. Dữ liệu lưu ở Supabase, trang chạy trên Cloudflare.
        </p>
        <p>
          <strong>Cách xóa:</strong> vào <a href="/bo-me" className="underline">trang bố mẹ</a>, bấm “Xóa hồ sơ và kết quả” cho từng bé. Muốn xóa tất cả, bấm “Xóa cả nhà” ở cùng trang: mọi hồ sơ, kết quả, mã PIN bố mẹ và dấu mã hóa của email đều bị xóa (nhà tự đăng ký).
        </p>
      </section>
      <section lang="en" className="flex flex-col gap-3">
        <h2 className="text-2xl font-extrabold text-sun">Privacy</h2>
        <p>Kids Lab is a small, family-run learning site for children. No ads, and data is never sold or shared.</p>
        <p>We store a child’s nickname, school year, colour, answers and game progress. Please do not use real full names.</p>
        <p>Google sign-in only asks for your email address. We do not keep it; we keep a keyed fingerprint so you return to the same family. We do not record IP addresses, device details, birthdays or photos.</p>
        <p>Your family and the site manager can see your data. In 2-player fights and on the leaderboard, children from other families only see a made-up player name, never your child’s nickname. It is stored with Supabase and the site runs on Cloudflare.</p>
        <p>
          To delete it, open the <a href="/bo-me" className="underline">parents page</a> and delete a child’s profile, or choose “Xóa cả nhà” there to erase your whole family.
        </p>
      </section>
    </main>
  );
}
