// MHA-21: xu Daily Challenge. Ghi ngay vào ví chờ trên máy, rồi gộp với bản trên máy chủ và chuyển vào ví của Quái Vật Tiếng Việt.
// Chưa gộp được (mạng lỗi, đóng trang sớm, đã đổi sang bé khác) thì xu nằm trong ví chờ tới lần mở Daily hay Quái Vật sau.
import { api } from './api.ts';
import { cleanProgress, collectCoins, holdCoins, loadProgress, mergeProgress, pendingCoins } from '@/lib/game/spelling.ts';

let running: Promise<void> = Promise.resolve(); // mỗi lúc chỉ gộp một lần

export function giveCoins(profileId: string, n: number): void {
  if (n > 0) holdCoins(window.localStorage, profileId, n);
  settleCoins(profileId);
}

export function settleCoins(profileId: string): void {
  running = running.then(() => settle(profileId)).catch(() => {});
}

async function settle(profileId: string): Promise<void> {
  if (!pendingCoins(window.localStorage, profileId)) return;
  // Cookie có thể đã là của bé khác (đổi người chơi ở tab khác): khi đó không đọc, không ghi gì.
  const me = await api.me();
  if (!me.ok || (me.data as { id?: unknown } | null)?.id !== profileId) return;
  const r = await api.spellingGet();
  if (!r.ok) return;
  const local = loadProgress(window.localStorage, profileId);
  const base = r.data?.progress ? mergeProgress(cleanProgress(r.data.progress), local) : local;
  await api.spellingPut(collectCoins(window.localStorage, profileId, base), profileId);
}
