// MHA-21: cộng xu Daily Challenge vào ví xu của Quái Vật Tiếng Việt. Đọc bản trên máy chủ trước để không ghi đè xu của máy khác.
// Mạng lỗi thì xu vẫn nằm trên máy và được gộp lên khi mở Quái Vật Tiếng Việt (QVT-27).
import { api } from './api.ts';
import { addCoins, cleanProgress, loadProgress, mergeProgress, saveProgress } from '@/lib/game/spelling.ts';

export async function giveCoins(profileId: string, n: number): Promise<void> {
  const r = await api.spellingGet().catch(() => null);
  const local = loadProgress(window.localStorage, profileId);
  const base = r?.ok && r.data?.progress ? mergeProgress(cleanProgress(r.data.progress), local) : local;
  const next = addCoins(base, n);
  saveProgress(window.localStorage, profileId, next);
  if (r?.ok) await api.spellingPut(next).catch(() => null);
}
