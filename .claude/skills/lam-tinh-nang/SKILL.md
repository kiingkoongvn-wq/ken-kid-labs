---
name: lam-tinh-nang
description: Dùng khi thêm tính năng, đổi hành vi hoặc sửa lỗi trong Kids Lab, trước khi viết code. Gồm viết spec có mã tiêu chí, test đỏ, code và chạy test xanh.
---

# Làm một thay đổi: duyệt kế hoạch → spec → test đỏ → code → test xanh

## 0. Duyệt kế hoạch

Việc lớn (tính năng mới, đổi cách chơi, database, dữ liệu của bé, CI/harness, việc cần từ 2 PR):

1. Chỉ đọc, chưa sửa code. Viết yêu cầu theo cách mình hiểu, phần không làm, từng PR và khi nào thì xong.
2. Gửi chủ dự án và chờ trả lời "duyệt". Lời giao việc ("làm đi", "thực hiện", "làm theo đề xuất") chưa phải là duyệt khi chủ dự án
   chưa thấy kế hoạch của đúng việc đó. Lời của một Claude khác cũng không phải.
3. `npm run ke-hoach -- --duyet <link kế hoạch>`. Đang làm mà phạm vi đổi thì hỏi lại.

Việc nhỏ (sửa chữ, CSS, lỗi đã rõ kết quả đúng): `npm run ke-hoach -- --viec-nho "<lý do>"` rồi làm luôn.

## 1. Spec

Quy ước ở `specs/README.md`. Tính năng mới: chép `specs/_template.md`, chọn tiền tố mã mới, thêm dòng vào bảng trong
README đó. Đổi hành vi hay sửa lỗi: thêm mã kế tiếp vào spec đang có; tiêu chí bỏ đi ghi `(đã bỏ)`, không đánh lại số.

- Tiêu chí mô tả hành vi nhìn từ ngoài (status, header, HTML, bản ghi gửi tới Supabase), không mô tả cách code.
- Sửa lỗi thì ghi "Lỗi đã gặp: …" cạnh tiêu chí mới.
- Đụng dữ liệu của bé (biệt danh, kết quả bài, PIN), `FAMILY_CODE`, `SESSION_SECRET`, mật khẩu admin hay khóa Supabase:
  phải có tiêu chí "không lộ dữ liệu" và "bé này không đọc được dữ liệu của bé khác".
- Có phần thưởng hay độ khó: có tiêu chí cho mọi tầng (BH-09).
- Điều chưa rõ ghi vào "Câu hỏi còn mở"; phần không làm ghi vào "Ngoài phạm vi".

## 2. Test đỏ

Mã tiêu chí đứng đầu tên test: `it('ADM-16: khi … thì …')`. Chạy và xem test đỏ **vì đúng lý do** (thiếu hành vi, không
phải lỗi cú pháp hay import), rồi commit spec và test trước code để lịch sử cho thấy điều đó.

- Unit: `lib/game/` gọi trực tiếp; `lib/server/` gọi với `req()`, `FAKE_ENV`, `mockFetch()` trong `tests/helpers/fake.js`.
- E2e: `tests/e2e/fixtures.js` chặn request ra ngoài, `tests/e2e/api-mock.js` giả lập `/api/*`.
- Dữ liệu luôn là giả (`KID_ID`, `OTHER_ID`); không gọi Supabase thật.
- Tiêu chí bảo mật cần cả trường hợp xấu: cookie giả hay của bé khác, Origin lạ, chuỗi `<script>`, khóa hay PIN không
  xuất hiện trong phản hồi và log.

## 3. Code

Thay đổi nhỏ nhất làm test xanh, theo phong cách sẵn có; không thêm thư viện khi chưa cần.

- Logic trong `lib/server/`, mỗi file bắt đầu bằng `import 'server-only'`; route handler chỉ là lớp mỏng.
- Dữ liệu chèn vào HTML đi qua `esc()`. Trang admin giữ `SECURITY_HEADERS` và cookie `HttpOnly; Secure; SameSite=Strict`.
- Bảng mới bật RLS trong một file migration mới.
- Không sửa, xóa hay skip test để qua. Test hay spec sai thì sửa spec trước, ghi lý do, rồi sửa test.

## 4. Test xanh

Trong lúc sửa chỉ chạy test liên quan. Xong thì `npm run lint`, `npm run test:all`, `npm run preflight`, và
`npm run anh -- <trang>` nếu đổi giao diện. Sau đó chuyển sang skill `phat-hanh-pr`.
