// Hàng đợi kết quả trên trình duyệt (PRG-08): mất mạng thì giữ lại, gửi sau theo lô.
export const BATCH = 20;
export const MAX_ITEMS = 200;

type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

// ids: gắn cho mỗi kết quả một mã ngẫu nhiên (cid) để gửi lại không thành hai dòng (SAV-10); api.attempts tách mã ra khi gửi.
export function createQueue<T = unknown>(storage: Storage, key: string, ids = false) {
  const load = (): T[] => {
    try {
      const v = JSON.parse(storage.getItem(key) ?? '[]');
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  const save = (items: T[]) => {
    try {
      if (items.length) storage.setItem(key, JSON.stringify(items));
      else storage.removeItem(key);
    } catch {
      // Bộ nhớ đầy hoặc bị chặn: bỏ qua, không làm hỏng trò chơi.
    }
  };
  let sending = false;
  return {
    add(items: T[]) {
      const tagged = ids ? items.map((x) => ({ cid: crypto.randomUUID(), ...x })) : items;
      save([...load(), ...tagged].slice(-MAX_ITEMS));
    },
    size: () => load().length,
    peek: (n: number) => load().slice(0, n),
    async flush(send: (batch: T[]) => Promise<boolean>) {
      if (sending) return;
      sending = true;
      try {
        for (;;) {
          const batch = load().slice(0, BATCH);
          if (!batch.length) return;
          let ok = false;
          try {
            ok = await send(batch);
          } catch {
            ok = false;
          }
          if (!ok) return;
          save(load().slice(batch.length));
        }
      } finally {
        sending = false;
      }
    },
  };
}
