# Spec: Sổ khai báo API và cách đọc khóa

## Bối cảnh

BH-12, BH-28, BH-29, BH-30, BH-32 và BH-40 đều do thêm hay sửa một đường vào mà quên hỏi: ai được gọi, giới hạn bao nhiêu, gửi hai lần cùng lúc thì sao.
Từ nay mỗi API phải khai báo câu trả lời trong `tests/helpers/api.js`, và test đọc khai báo đó để kiểm thật.

## Tiêu chí chấp nhận

| Mã | Tiêu chí | Test |
|---|---|---|
| API-01 | Mọi cặp method + đường dẫn trong `app/**/route.ts` có đúng một dòng khai báo; thiếu hay thừa đều đỏ | unit |
| API-02 | Khai báo `login: true` (nhập mã, PIN, mật khẩu) thì worker đếm lượt theo IP; không khai báo thì worker không đếm. `/admin`, đăng nhập và `/bo-me` bắt buộc khai báo `login` | it |
| API-03 | API ghi dữ liệu phải nêu trần lượng ghi (`tran`) và mã test gửi cùng lúc (`dongThoi`); test đó phải có thật trong `tests/it/` hay `tests/st/` và tên nói rõ là gửi cùng lúc. Đường không giữ số đếm nào thì ghi lý do ở `khongDem` | unit |
| API-04 | API khai báo `auth: 'kid'` hay `'home'` thì chưa đăng nhập nhận 401 trên server thật | st |
| API-05 | Cùng một trận Brain Battle gửi 6 lần cùng lúc chỉ ghi một dòng | st |
| API-06 | Bé tạo 5 phòng đấu cùng lúc thì chỉ còn nhiều nhất một phòng chờ; cùng một câu trả lời gửi 6 lần chỉ ghi một dòng | st |
| API-07 | Sticker cộng 6 lần cùng lúc không lỗi; máy bé gửi bản gộp sau đó thì máy chủ có đủ số (STK-16, STK-17) | st |
| API-08 | Hai máy gửi tiến độ Quái Vật Tiếng Việt cùng lúc không lỗi; máy nào gửi lại thì máy chủ có đủ cả hai | st |
| API-10 | Hàm tìm nhà của một email Google mới được gọi 4 lần cùng lúc thì chỉ tạo một nhà, cả 4 lần ra cùng số nhà | st |
| API-09 | Biến môi trường trong `lib/server/`, `app/`, `worker/` chỉ được đọc qua `secretText` hay `rawSecret` của `lib/server/env.ts`. `secretText` bỏ khoảng trắng, xuống dòng ở hai đầu và ký tự ẩn ở mọi chỗ. Trừ `LOGIN_LIMITER`, là binding chứ không phải chữ | it |

## Ghi chú

- `SESSION_SECRET` đọc bằng `rawSecret`, giữ nguyên từng ký tự: dấu nhận chủ nhà (GGL-24) tính từ khóa này. Nếu giá trị đang dùng có dính
  xuống dòng mà ta bắt đầu bỏ đi, mọi nhà tự đăng ký sẽ mất liên kết với hồ sơ của bé.
- `FAMILY_CODE` ngắn hơn 8 ký tự sau khi làm sạch thì đường nhập mã trả 503. Đăng nhập Google không bị ảnh hưởng.
- `ADMIN_PASSWORD` và mật khẩu bố mẹ gõ vào đều được bỏ khoảng trắng ở hai đầu trước khi so.
