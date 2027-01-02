// Sổ khai báo API (specs/api.md, API-01..04). Thêm route thì thêm dòng ở đây, test sẽ hỏi đủ ba câu:
//   auth: ai gọi được. 'kid' = bé đã đăng nhập, 'home' = máy đã vào nhà, 'page' = trang tự hiện khung đăng nhập, 'open' = ai cũng được (nêu vì sao)
//   login: true khi nhận mã, PIN hay mật khẩu: worker phải đếm lượt theo IP
//   ghi: true khi ghi dữ liệu: phải có `tran` (trần lượng ghi) và `dongThoi` (mã test gửi cùng lúc), hoặc `khongDem` (vì sao không cần)
export const API = {
  'GET /admin': { auth: 'page' },
  'POST /admin': { auth: 'page', login: true, ghi: true, tran: 'chỉ chủ dự án vào được', khongDem: 'một người dùng, bấm hai lần thì thấy hai hồ sơ và xóa được một' },
  'GET /bo-me': { auth: 'page' },
  'POST /bo-me': { auth: 'page', login: true, ghi: true, tran: 'số hồ sơ mỗi nhà (GGL-25), số nhà tự tạo MAX_AUTO', dongThoi: 'GGL-12' },
  'GET /api/me': { auth: 'kid' },
  'GET /api/history': { auth: 'kid' },
  'GET /api/stats': { auth: 'kid' },
  'GET /api/reviews': { auth: 'kid' },
  'GET /api/levels': { auth: 'kid' },
  'GET /api/companion-icons': { auth: 'kid' },
  'GET /api/companion-icons/[name]/[stage]': { auth: 'kid' },
  'GET /api/profiles': { auth: 'home' },
  'POST /api/attempts': { auth: 'kid', ghi: true, tran: 'trigger kid_write_cap (HTH-12)', dongThoi: 'HTH-09' },
  'POST /api/battles': { auth: 'kid', ghi: true, tran: 'trigger kid_write_cap', dongThoi: 'API-05' },
  'GET /api/duel': { auth: 'kid' },
  'POST /api/duel': { auth: 'kid', ghi: true, tran: 'trigger kid_write_cap, một phòng chờ mỗi bé', dongThoi: 'API-06' },
  'GET /api/save': { auth: 'kid' },
  'PUT /api/save': { auth: 'kid', ghi: true, tran: 'một dòng mỗi bé, MAX_SAVE', dongThoi: 'HTH-10' },
  'GET /api/spelling': { auth: 'kid' },
  'PUT /api/spelling': { auth: 'kid', ghi: true, tran: 'một dòng mỗi bé, MAX_PROGRESS', dongThoi: 'API-08' },
  'GET /api/stickers': { auth: 'kid' },
  'POST /api/stickers': { auth: 'kid', ghi: true, tran: '12 dòng mỗi bé, tối đa 999', dongThoi: 'API-07' },
  'POST /api/session/family': { auth: 'open', vi: 'chính là bước nhập mã gia đình', login: true },
  'POST /api/session/login': { auth: 'home', login: true, ghi: true, tran: 'chỉ sửa bộ đếm của hồ sơ có sẵn', dongThoi: 'HTH-08' },
  'POST /api/session/logout': { auth: 'open', vi: 'chỉ xóa cookie của chính máy đó' },
  'GET /api/session/google': { auth: 'open', vi: 'chỉ chuyển tới trang đăng nhập của Google' },
  'GET /api/session/google/callback': { auth: 'open', vi: 'Google đưa quay về, có state kiểm', login: true, ghi: true, tran: 'MAX_AUTO nhà tự tạo', dongThoi: 'API-10' },
};
