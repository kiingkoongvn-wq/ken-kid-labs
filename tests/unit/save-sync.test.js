// SAV-11, SAV-12 (specs/luu-db.md): components/saveSync.ts thật, với máy chủ giả một dòng theo luật rev của /api/save.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { KID_ID, OTHER_ID } from '../helpers/fake.js';
import { cleanSave } from '../../lib/game/save.ts';

const CODE = `kl_code_${KID_ID}`;
const code = (unlocked) => ({ unlocked, stars: [3, 0, 0, 0] });
let map, db, puts, events, sync, onPut;

beforeEach(async () => {
  vi.resetModules();
  map = new Map();
  events = {};
  const on = (name, f) => void (events[name] = f);
  const localStorage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k) };
  vi.stubGlobal('window', { localStorage, setTimeout: (...a) => setTimeout(...a), addEventListener: on });
  vi.stubGlobal('document', { visibilityState: 'hidden', addEventListener: on });
  db = { id: KID_ID, rev: 0, save: null };
  puts = [];
  onPut = null;
  const { api: fresh } = await import('../../components/api.ts');
  vi.spyOn(fresh, 'saveGet').mockImplementation(async () => ({ ok: true, status: 200, data: JSON.parse(JSON.stringify(db)) }));
  vi.spyOn(fresh, 'savePut').mockImplementation(async (body) => {
    puts.push(body);
    onPut?.();
    if (body.id !== db.id || body.rev !== db.rev) return { ok: false, status: 409, data: null };
    db = { ...db, rev: db.rev + 1, save: JSON.parse(JSON.stringify(body.save)) };
    return { ok: true, status: 200, data: { id: db.id, rev: db.rev } };
  });
  sync = { ...(await import('../../components/saveSync.ts')), api: fresh };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const elsewhere = (save) => (db = { ...db, rev: db.rev + 1, save: cleanSave(save) });

describe('đồng bộ tiến độ ở trình duyệt', () => {
  it('SAV-11: máy khác ghi đúng lúc đang gửi (409) thì đọc lại, gộp rồi gửi lại', async () => {
    map.set(CODE, JSON.stringify(code(2)));
    onPut = () => {
      onPut = null;
      elsewhere({ code: code(1), best: { math: 50 } });
    };
    await sync.syncSave(KID_ID);
    expect(puts).toHaveLength(2);
    expect(db.save).toMatchObject({ code: code(2), best: { math: 50 } });
    expect(JSON.parse(map.get(CODE))).toEqual(code(2));
  });

  it('SAV-11: phản hồi tới sau 3 giây thì không đụng bản bé đang chơi', async () => {
    vi.useFakeTimers();
    elsewhere({ code: code(4) });
    let reply;
    sync.api.saveGet.mockImplementationOnce(() => new Promise((done) => (reply = done)));
    const waiting = sync.syncSave(KID_ID);
    await vi.advanceTimersByTimeAsync(3000);
    await waiting;
    reply({ ok: true, status: 200, data: db });
    await vi.runAllTimersAsync();
    expect(map.has(CODE)).toBe(false);
  });

  it('SAV-11: rời trang khi máy khác vừa ghi thì gộp rồi gửi lại', async () => {
    await sync.syncSave(KID_ID);
    elsewhere({ best: { math: 90 } });
    map.set(CODE, JSON.stringify(code(3)));
    events.pagehide();
    await vi.waitFor(() => expect(db.save).toMatchObject({ code: code(3), best: { math: 90 } }));
  });

  it('SAV-11: lần đầu lỗi mạng thì có mạng lại là gửi', async () => {
    map.set(CODE, JSON.stringify(code(2)));
    sync.api.saveGet.mockRejectedValueOnce(new Error('mất mạng'));
    await sync.syncSave(KID_ID);
    expect(puts).toHaveLength(0);
    events.online();
    await vi.waitFor(() => expect(db.save?.code).toEqual(code(2)));
  });

  it('SAV-12: cookie đã là của bé khác, trước hoặc giữa lúc đồng bộ, thì không ghi gì ở cả hai phía', async () => {
    map.set(CODE, JSON.stringify(code(2)));
    const theirs = { id: OTHER_ID, rev: 7, save: cleanSave({ code: code(4) }) };
    db = theirs;
    await sync.syncSave(KID_ID);
    expect(puts).toHaveLength(0);
    db = { id: KID_ID, rev: 0, save: null };
    onPut = () => (db = theirs);
    await sync.syncSave(KID_ID);
    expect(db).toEqual(theirs);
    expect([...map.keys()].filter((k) => k.includes(OTHER_ID))).toEqual([]);
    expect(JSON.parse(map.get(CODE))).toEqual(code(2));
  });
});
