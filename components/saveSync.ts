// Đồng bộ tiến độ của bé với máy chủ (SAV-11, SAV-12). Quy tắc gộp nằm ở lib/game/save.ts; ở đây chỉ có mạng và thời điểm.
// Mở trang: đồng bộ rồi mới vào game. Rời trang: gửi bản mới nhất. Mạng lỗi thì chơi bằng bản trên máy.
import { api } from './api.ts';
import { cleanSave, mergeSave, readLocal, saveBase, settleBase, writeLocal, type LocalSave, type Save } from '@/lib/game/save.ts';

const WAIT_MS = 3000;
const TRIES = 3;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

let last: { id: string; rev: number; server: Save } | null = null; // bản máy chủ biết gần nhất, để gửi nhanh khi rời trang
let current: string | null = null; // bé đang chơi, nhớ cả khi lần đồng bộ đầu bị lỗi
let sending = false;

// Máy chủ đã nhận bản gộp nhưng bé đang chơi: không đụng tiến độ trên máy, chỉ ghi nhớ phần đã khớp.
const remember = (id: string, sent: LocalSave, merged: Save) => saveBase(window.localStorage, id, readLocal(window.localStorage, id).meta, settleBase(sent.base, sent.save, merged));

async function run(id: string, playing: () => boolean): Promise<void> {
  for (let i = 0; i < TRIES; i++) {
    const r = await api.saveGet();
    // Cookie có thể đã là của bé khác (đổi người chơi ở tab khác): không đọc, không ghi gì.
    if (!r.ok || r.data?.id !== id) return;
    const server = cleanSave(r.data.save);
    let rev = Number(r.data.rev) || 0;
    const local = readLocal(window.localStorage, id);
    const merged = mergeSave(server, local.save, local.base);
    let agreed = same(server, merged);
    if (!agreed) {
      const p = await api.savePut({ id, rev, save: merged });
      if (p.status === 409) continue; // máy khác vừa ghi: đọc lại rồi gộp lại
      agreed = p.ok;
      if (p.ok) rev = Number(p.data?.rev) || 0;
    }
    if (agreed && id === current) last = { id, rev, server: merged };
    if (playing() || !same(readLocal(window.localStorage, id).save, local.save)) {
      if (agreed) remember(id, local, merged);
    } else writeLocal(window.localStorage, id, local, merged, agreed);
    return;
  }
}

// Trước khi vào sảnh hay vào game: chờ tối đa 3 giây.
export async function syncSave(id: string): Promise<void> {
  listen();
  if (last?.id !== id) last = null;
  current = id;
  let late = false;
  await Promise.race([
    run(id, () => late).catch(() => {}),
    new Promise<void>((done) => window.setTimeout(done, WAIT_MS)),
  ]);
  late = true;
}

// Giữa lúc chơi (xong một trận, có mạng lại).
export const pushSave = (id: string): Promise<void> => run(id, () => true).catch(() => {});

// Thay cho api.me() ở đầu mỗi game: biết bé nào đang chơi rồi đồng bộ tiến độ của bé đó.
export async function enter() {
  const r = await api.me();
  const id = r.ok ? r.data?.id : null;
  if (typeof id === 'string') await syncSave(id);
  return r;
}

function leave() {
  if (sending || !current) return;
  if (!last) return void pushSave(current);
  const { id, rev, server } = last;
  const local = readLocal(window.localStorage, id);
  const merged = mergeSave(server, local.save, local.base);
  if (same(server, merged)) return;
  sending = true;
  api
    .savePut({ id, rev, save: merged }, true)
    .then((p) => {
      if (p.status === 409) return pushSave(id); // máy khác vừa ghi: đọc lại rồi gộp
      if (!p.ok) return;
      last = { id, rev: Number(p.data?.rev) || 0, server: merged };
      remember(id, local, merged);
    })
    .catch(() => {})
    .finally(() => {
      sending = false;
    });
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && leave());
  window.addEventListener('pagehide', leave);
  window.addEventListener('online', () => current && void pushSave(current));
}
