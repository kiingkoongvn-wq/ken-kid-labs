// Giả lập /api/* của Kids Lab trong trình duyệt (không cần Supabase hay khóa).
export const KEN = { id: '11111111-2222-4333-8444-555555555555', name: 'Ken', grade: 7, color: 'mint' };
export const AYA = { id: '99999999-8888-4777-8666-555555555555', name: 'Aya', grade: 8, color: 'pink' };

// skipPin: giả lập SKIP_PIN="1" (PRF-19): danh sách hồ sơ có pinRequired: false, login không cần PIN.
// PNG 1×1 (ICO-12): ảnh icon giả.
export const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// icons: dữ liệu GET /api/companion-icons (mặc định chưa có icon); iconsStatus: mã trả về của danh sách.
export async function mockApi(page, { loggedIn = false, skipPin = false, icons = { icons: [] }, iconsStatus = 200, spelling = null, stickers = {}, levels = null, save = undefined, history = null, google = false } = {}) {
  // Sửa 12/2026 (STK-16, QVT-26): sticker và tiến độ Quái Vật trên máy chủ giả; spelling: bản GET ban đầu, stickers: bộ sưu tập ban đầu.
  const state = { loggedIn, family: loggedIn, attempts: [], logout: 0, logins: [], iconLists: 0, iconImages: [], spelling, spellingPuts: [], stickers: { ...stickers }, stickerPosts: [] };
  // Thêm 12/2026 (SAV-xx): save: bản tiến độ trên máy chủ giả (null là chưa có). Không truyền thì /api/save trả 404 như máy chủ đang lỗi,
  // nên các test cũ đặt sẵn localStorage vẫn chơi bằng đúng bản đó (SAV-11).
  Object.assign(state, { save, rev: save ? 1 : 0, savePuts: [], saveReads: 0, battles: [], history });
  // GGL-20: google 'ready' là đã cấu hình nhưng chưa đăng nhập, 'in' là máy đã vào bằng Google.
  if (google === 'in') state.family = true;
  Object.assign(state, { google, leaves: 0 });
  const list = () => (state.google === 'in' ? { profiles: [KEN, AYA], google: true } : skipPin ? { profiles: [KEN, AYA], pinRequired: false } : { profiles: [KEN, AYA] });
  await page.route('**/api/**', async (route) => {
    const r = route.request();
    const url = new URL(r.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    switch (`${r.method()} ${url.pathname}`) {
      case 'GET /api/me':
        return state.loggedIn ? json(200, KEN) : json(401, { error: 'unauthorized' });
      case 'GET /api/profiles':
        return state.family ? json(200, list()) : json(401, { error: 'unauthorized', ...(state.google ? { google: true } : {}) });
      case 'POST /api/session/family':
        if (r.postDataJSON().code === 'fake-family-code') {
          state.family = true;
          return json(200, list());
        }
        return json(401, { error: 'wrong code' });
      case 'POST /api/session/login':
        state.logins.push(r.postDataJSON());
        if (r.postDataJSON().pin === '2468' || (skipPin && state.family)) {
          state.loggedIn = true;
          return json(200, { ok: true });
        }
        return json(401, { error: 'wrong pin' });
      case 'POST /api/session/logout':
        state.loggedIn = false;
        state.logout++;
        return json(200, { ok: true });
      case 'POST /api/session/leave':
        Object.assign(state, { family: false, loggedIn: false, google: 'ready', leaves: state.leaves + 1 });
        return json(200, { ok: true });
      case 'GET /api/reviews':
        return json(200, { due: [{ skill: 'neg.add', level: 1, due_on: '2026-12-01' }, { skill: 'eq.both', level: 2, due_on: '2026-12-02' }] });
      case 'GET /api/companion-icons':
        state.iconLists++;
        return json(iconsStatus, iconsStatus === 200 ? icons : { error: 'x' });
      case 'POST /api/attempts':
        state.attempts.push(r.postDataJSON());
        return json(200, { ok: true });
      case 'POST /api/battles':
        state.battles.push(r.postDataJSON());
        return json(200, { ok: true });
      case 'GET /api/history':
        if (!state.loggedIn) return json(401, { error: 'unauthorized' });
        return state.history ? json(200, state.history) : json(502, { error: 'x' });
      case 'GET /api/save':
        state.saveReads++;
        if (state.save === undefined) break;
        return json(200, { id: KEN.id, rev: state.rev, save: state.save });
      case 'PUT /api/save': {
        if (state.save === undefined) break;
        const b = r.postDataJSON();
        state.savePuts.push(b);
        if (b.id !== KEN.id || b.rev !== state.rev) return json(409, { error: 'conflict' });
        state.save = b.save;
        state.rev++;
        return json(200, { id: KEN.id, rev: state.rev });
      }
      // MHA-05: tầng khoa học theo chủ đề; mặc định mọi chủ đề ở tầng 1.
      case 'GET /api/levels':
        state.levelReads = (state.levelReads ?? 0) + 1;
        return state.loggedIn ? json(200, { science: levels ?? {} }) : json(401, { error: 'unauthorized' });
      case 'GET /api/spelling':
        return state.loggedIn ? json(200, { progress: state.spelling }) : json(401, { error: 'unauthorized' });
      case 'PUT /api/spelling': {
        const p = r.postDataJSON().progress;
        state.spellingPuts.push(p);
        state.spelling = p;
        return json(200, { progress: p });
      }
      case 'GET /api/stickers':
        return state.loggedIn ? json(200, { stickers: state.stickers }) : json(401, { error: 'unauthorized' });
      case 'POST /api/stickers': {
        const b = r.postDataJSON();
        state.stickerPosts.push(b);
        if (b.add) state.stickers[b.add] = Math.min(999, (state.stickers[b.add] ?? 0) + 1);
        if (b.merge) for (const [k, v] of Object.entries(b.merge)) state.stickers[k] = Math.max(state.stickers[k] ?? 0, v);
        return json(200, { stickers: state.stickers });
      }
    }
    if (r.method() === 'GET' && /^\/api\/companion-icons\/(Aquo|Fuwa|Mebu|Pip)\/[123]$/.test(url.pathname)) {
      state.iconImages.push(url.pathname + url.search);
      return route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG });
    }
    return json(404, { error: 'not found' });
  });
  return state;
}
