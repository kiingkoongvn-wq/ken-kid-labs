// Giả lập /api/* của Kids Lab trong trình duyệt (không cần Supabase hay khóa).
export const KEN = { id: '11111111-2222-4333-8444-555555555555', name: 'Ken', grade: 7, color: 'mint' };
export const AYA = { id: '99999999-8888-4777-8666-555555555555', name: 'Aya', grade: 8, color: 'pink' };

export async function mockApi(page, { loggedIn = false } = {}) {
  const state = { loggedIn, family: loggedIn, attempts: [], logout: 0 };
  await page.route('**/api/**', async (route) => {
    const r = route.request();
    const url = new URL(r.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    switch (`${r.method()} ${url.pathname}`) {
      case 'GET /api/me':
        return state.loggedIn ? json(200, KEN) : json(401, { error: 'unauthorized' });
      case 'GET /api/profiles':
        return state.family ? json(200, { profiles: [KEN, AYA] }) : json(401, { error: 'unauthorized' });
      case 'POST /api/session/family':
        if (r.postDataJSON().code === 'fake-family-code') {
          state.family = true;
          return json(200, { profiles: [KEN, AYA] });
        }
        return json(401, { error: 'wrong code' });
      case 'POST /api/session/login':
        if (r.postDataJSON().pin === '2468') {
          state.loggedIn = true;
          return json(200, { ok: true });
        }
        return json(401, { error: 'wrong pin' });
      case 'POST /api/session/logout':
        state.loggedIn = false;
        state.logout++;
        return json(200, { ok: true });
      case 'GET /api/reviews':
        return json(200, { due: [{ skill: 'neg.add', level: 1, due_on: '2026-12-01' }, { skill: 'eq.both', level: 2, due_on: '2026-12-02' }] });
      case 'POST /api/attempts':
        state.attempts.push(r.postDataJSON());
        return json(200, { ok: true });
    }
    return json(404, { error: 'not found' });
  });
  return state;
}
