// Gọi API của chính Kids Lab từ trình duyệt. Không gửi mã hồ sơ: máy chủ lấy từ cookie.
import type { KidLevels } from '@/lib/game/kid-levels.ts';
import { setServerTime } from '@/lib/game/schedule.ts';
// levels: chỉ có ở /api/me, khi bố mẹ đã đặt level (LVL-04).
export type Profile = { id: string; name: string; grade: number; color: string; levels?: KidLevels };

async function call(path: string, init?: RequestInit) {
  const res = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  setServerTime(res.headers.get('date'));
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok, data: data as Record<string, unknown> | null };
}

export const api = {
  me: () => call('/api/me'),
  profiles: () => call('/api/profiles'),
  family: (code: string) => call('/api/session/family', { method: 'POST', body: JSON.stringify({ code }) }),
  login: (profileId: string, pin?: string) =>
    call('/api/session/login', { method: 'POST', body: JSON.stringify(pin === undefined ? { profileId } : { profileId, pin }) }),
  logout: () => call('/api/session/logout', { method: 'POST', body: '{}' }),
  reviews: () => call('/api/reviews'),
  levels: () => call('/api/levels'), // MHA-05
  // cid do hàng đợi gắn (SAV-10) gửi riêng trong ids, để mỗi kết quả vẫn đúng các trường cũ.
  // id: bé của hàng đợi; máy chủ từ chối (409) nếu tab khác đã đổi sang bé khác (SAV-12).
  attempts: async (items: Record<string, unknown>[], id?: string) => {
    const attempts = items.map(({ cid: _, ...a }) => a);
    const ids = items.some((x) => x.cid) ? items.map((x) => x.cid ?? crypto.randomUUID()) : undefined;
    const r = await call('/api/attempts', { method: 'POST', body: JSON.stringify({ id, attempts, ids }) });
    // Một kết quả hỏng làm máy chủ từ chối cả lô: gửi lại từng cái để chỉ mất cái hỏng (SLP-03). Có mã riêng nên gửi lại không thành hai dòng.
    if (r.status !== 400 || !ids || items.length < 2) return r;
    for (let i = 0; i < items.length; i++) {
      const one = await call('/api/attempts', { method: 'POST', body: JSON.stringify({ id, attempts: [attempts[i]], ids: [ids[i]] }) });
      if (!one.ok && one.status !== 400) return one;
    }
    return { status: 200, ok: true, data: null };
  },
  duel: (room?: string) => call(room ? `/api/duel?room=${room}` : '/api/duel'), // DAU-05
  duelDo: (body: Record<string, unknown>) => call('/api/duel', { method: 'POST', body: JSON.stringify(body) }),
  battles: (id: string, battles: unknown[]) => call('/api/battles', { method: 'POST', body: JSON.stringify({ id, battles }) }), // SAV-09
  history: () => call('/api/history'), // SAV-15
  saveGet: () => call('/api/save'), // SAV-07
  savePut: (body: { id: string; rev: number; save: unknown }, leaving = false) => call('/api/save', { method: 'PUT', body: JSON.stringify(body), keepalive: leaving }),
  // Sửa 12/2026: sticker (STK-16) và tiến độ Quái Vật Tiếng Việt (QVT-26) lưu cả trên máy chủ.
  stickers: () => call('/api/stickers'),
  // who: bé mà trang này đang chơi; cookie đã là bé khác thì máy chủ trả 409, không ghi (SLP-01).
  stickerAdd: (id: string, who: string) => call('/api/stickers', { method: 'POST', body: JSON.stringify({ id: who, add: id }) }),
  stickerMerge: (merge: Record<string, number>, who: string) => call('/api/stickers', { method: 'POST', body: JSON.stringify({ id: who, merge }) }),
  spellingGet: () => call('/api/spelling'),
  spellingPut: (progress: unknown, who: string) => call('/api/spelling', { method: 'PUT', body: JSON.stringify({ id: who, progress }) }),
};

export const PROFILE_COLORS: Record<string, string> = {
  mint: '#3ee0b0',
  pink: '#ff5fa2',
  sky: '#5ab8ff',
  sun: '#ffd23f',
  grape: '#b388ff',
  coral: '#ff7a6b',
};
export const profileColor = (c: string) => PROFILE_COLORS[c] ?? '#ffd23f';
