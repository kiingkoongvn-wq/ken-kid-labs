// Lỗi các agent phá thử tìm ra (specs/sua-loi-pha-thu.md, SLP-01, 02, 03, 05, 06).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { FAKE_ENV, KID_ID, OTHER_ID, req, mockFetch, jsonRes } from '../helpers/fake.js';
import { signKid } from '../../lib/server/session.ts';
import { handleSpellingPut } from '../../lib/server/spelling.ts';
import { handleStickersPost } from '../../lib/server/stickers.ts';
import { handleSavePut } from '../../lib/server/save.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { cleanSave, readLocal } from '../../lib/game/save.ts';
import { dailyKey, saveDaily } from '../../lib/game/daily.ts';
import { addDays, tokyoToday } from '../../lib/game/schedule.ts';
import { api } from '../../components/api.ts';
import * as stickers from '../../lib/game/stickers.ts';

const cookie = async () => `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
const U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
afterEach(() => vi.unstubAllGlobals());

describe('agent phá thử: dữ liệu', () => {
  it('SLP-01: tiến độ và sticker của bé khác bị từ chối, không ghi gì', async () => {
    const send = async (h, path, method, body) => h(req(path, { method, body, cookie: await cookie() }), FAKE_ENV);
    const f = mockFetch(() => jsonRes([]));
    expect((await send(handleSpellingPut, '/api/spelling', 'PUT', { id: OTHER_ID, progress: { coins: 9 } })).status).toBe(409);
    for (const b of [{ add: 'Pip-1' }, { merge: { 'Pip-1': 2 } }]) expect((await send(handleStickersPost, '/api/stickers', 'POST', { id: OTHER_ID, ...b })).status).toBe(409);
    expect(f).not.toHaveBeenCalled();
    for (const id of [KID_ID, undefined]) {
      expect((await send(handleSpellingPut, '/api/spelling', 'PUT', { id, progress: { coins: 9 } })).status).toBe(200);
      expect((await send(handleStickersPost, '/api/stickers', 'POST', { id, add: 'Pip-1' })).status).toBe(200);
    }
    expect((await send(handleSpellingPut, '/api/spelling', 'PUT', { id: 5, progress: {} })).status).toBe(400);
    expect((await send(handleSpellingPut, '/api/spelling', 'PUT', { la: 1, progress: {} })).status).toBe(400);
  });

  it('SLP-02: máy chạy nhanh 1–3 ngày không xóa chuỗi Daily đang lưu', async () => {
    const yesterday = addDays(tokyoToday(), -1);
    const daily = (lastDate, streak) => ({ lastDate, streak, best: 10, correct: 3, stars: 1 });
    for (const ahead of [1, 2, 3]) {
      let saved = null;
      mockFetch((_, init) => {
        if (!init.method || init.method === 'GET') return jsonRes([{ rev: 4, data: { daily: daily(yesterday, 10) } }]);
        saved = JSON.parse(init.body).data;
        return jsonRes([{ rev: 5 }]);
      });
      const save = { ...cleanSave(null), daily: daily(addDays(tokyoToday(), ahead), 1) };
      expect((await handleSavePut(req('/api/save', { method: 'PUT', body: { id: KID_ID, rev: 4, save }, cookie: await cookie() }), FAKE_ENV)).status).toBe(200);
      expect(saved.daily, `nhanh ${ahead} ngày`).toMatchObject({ lastDate: yesterday, streak: 10, best: 10 });
    }
  });

  it('SLP-02: máy chạy nhanh gửi lại bản tương lai nhiều ngày thì chuỗi không tự tăng', async () => {
    const saved = { lastDate: addDays(tokyoToday(), -2), streak: 10, best: 10, correct: 3, stars: 1 };
    let wrote = null;
    mockFetch((_, init) => {
      if (!init.method || init.method === 'GET') return jsonRes([{ rev: 4, data: { daily: saved } }]);
      wrote = JSON.parse(init.body).data;
      return jsonRes([{ rev: 5 }]);
    });
    const save = { ...cleanSave(null), daily: { lastDate: addDays(tokyoToday(), 300), streak: 1, best: 1, correct: 3, stars: 1 } };
    await handleSavePut(req('/api/save', { method: 'PUT', body: { id: KID_ID, rev: 4, save }, cookie: await cookie() }), FAKE_ENV);
    expect(wrote.daily).toEqual(saved);
  });

  it('SLP-02: máy bé lấy giờ của máy chủ, và bỏ bản Daily ở tương lai còn lại trên máy', async () => {
    const map = new Map();
    const store = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
    const real = tokyoToday();
    try {
      // Máy chạy chậm 3 ngày so với máy chủ, rồi nhanh 2 ngày.
      for (const off of [3, -2]) {
        mockFetch(() => new Response('{}', { headers: { Date: new Date(Date.now() + off * 86400000).toUTCString() } }));
        await api.me();
        expect(dailyKey()).toBe(addDays(real, off));
      }
      // Bản hỏng ghi "ngày mai" theo máy: hôm sau chỉ mở trang thì chuỗi của máy chủ vẫn còn.
      saveDaily(store, KID_ID, { lastDate: real, streak: 1, best: 1, correct: 3, stars: 1 });
      expect(readLocal(store, KID_ID).save.daily).toBeNull();
    } finally {
      mockFetch(() => new Response('{}', { headers: { Date: new Date().toUTCString() } }));
      await api.me();
    }
    expect(readLocal(store, KID_ID).save.daily).toMatchObject({ lastDate: real });
  });

  it('SLP-03: một dòng hỏng thì chỉ bỏ dòng đó, lỗi khác thì giữ cả lô', async () => {
    const items = [1, 2, 3].map((n) => ({ cid: U(n), time_ms: n === 2 ? -5 : 10 }));
    const run = async (bad) => {
      const got = [];
      mockFetch((_, init) => {
        const { attempts, ids, id } = JSON.parse(init.body);
        expect(id).toBe(KID_ID);
        if (attempts.some((a) => a.time_ms < 0)) return jsonRes({}, 400);
        if (bad && ids.includes(U(3))) return jsonRes({}, bad);
        got.push(...ids);
        return jsonRes({ ok: true });
      });
      return { r: await api.attempts(items, KID_ID), got };
    };
    const a = await run();
    expect(a.r.ok).toBe(true);
    expect(a.got).toEqual([U(1), U(3)]);
    expect((await run(502)).r).toMatchObject({ ok: false, status: 502 });
  });

  it('SLP-05: sticker chờ được cộng vào số của máy chủ', () => {
    const map = new Map();
    const store = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
    stickers.holdSticker(store, 'x', 'Pip-1');
    stickers.holdSticker(store, 'x', 'Pip-1');
    stickers.holdSticker(store, 'x', 'la');
    expect(stickers.waitingStickers(store, 'x')).toEqual({ 'Pip-1': 2 });
    expect(stickers.plusWaiting({ 'Pip-1': 5, 'Aquo-1': 1 }, { 'Pip-1': 2, 'Mebu-1': 1 })).toEqual({ 'Pip-1': 7, 'Aquo-1': 1, 'Mebu-1': 1 });
    expect(stickers.plusWaiting({ 'Pip-1': 999 }, { 'Pip-1': 2 })).toEqual({ 'Pip-1': 999 });
    stickers.clearWaiting(store, 'x');
    expect(stickers.waitingStickers(store, 'x')).toEqual({});
    map.set('kl_sticker_wait_x', 'hỏng');
    expect(stickers.waitingStickers(store, 'x')).toEqual({});
  });

  it('SLP-06: kết quả đã ghi hôm trước không đổi lịch ôn lần nữa', async () => {
    const attempt = (correct) => ({ game: 'math', skill: 'neg.add', template: 'neg.add', tier: 1, params: {}, answer: '1', correct, time_ms: 5 });
    const send = async ({ old, review }) => {
      let reviews = null;
      mockFetch((url, init) => {
        if (url.includes('kid_reviews') && init.method === 'POST') reviews = JSON.parse(init.body);
        else if (url.includes('kid_reviews')) return jsonRes(review ? [review] : []);
        else if (url.includes('created_at=lt.')) return jsonRes(old.map((client_id) => ({ client_id })));
        return jsonRes([]);
      });
      const body = { id: KID_ID, attempts: [attempt(true)], ids: [U(1)] };
      expect((await handleAttempts(req('/api/attempts', { method: 'POST', body, cookie: await cookie() }), FAKE_ENV)).status).toBe(200);
      return reviews[0];
    };
    const review = { skill: 'neg.add', level: 1, due_on: tokyoToday() };
    expect((await send({ old: [], review })).level).toBe(2);
    expect(await send({ old: [U(1)], review })).toMatchObject({ level: 1, due_on: tokyoToday() });
    expect((await send({ old: [U(1)], review: null })).level).toBeGreaterThanOrEqual(1);
  });
});
