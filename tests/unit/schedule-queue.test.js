// PRG-05: lịch ôn ngắt quãng. PRG-08: hàng đợi kết quả trên trình duyệt.
import { describe, it, expect, vi } from 'vitest';
import { INTERVALS, applyResult, isMastered, tokyoToday, addDays } from '../../lib/game/schedule.ts';
import { createQueue } from '../../lib/game/queue.ts';

describe('lịch ôn', () => {
  const today = '2026-12-12';

  it('PRG-05: đúng thì tăng mức, khoảng ôn 1, 3, 7, 14, 30 ngày', () => {
    expect(INTERVALS).toEqual([1, 3, 7, 14, 30]);
    let r = applyResult(null, true, today);
    expect(r).toEqual({ level: 1, due_on: '2026-12-13' });
    r = applyResult(r, true, today);
    expect(r).toEqual({ level: 2, due_on: '2026-12-15' });
    r = applyResult({ level: 4, due_on: today }, true, today);
    expect(r).toEqual({ level: 5, due_on: '2027-01-11' });
    r = applyResult({ level: 5, due_on: today }, true, today);
    expect(r.level).toBe(5);
  });

  it('PRG-05: sai thì về mức 1, ôn lại ngày mai', () => {
    expect(applyResult({ level: 4, due_on: today }, false, today)).toEqual({ level: 1, due_on: '2026-12-13' });
    expect(applyResult(null, false, today)).toEqual({ level: 1, due_on: '2026-12-13' });
  });

  it('PRG-05: mức 4 trở lên là thuộc; ngày tính theo giờ Nhật', () => {
    expect(isMastered(3)).toBe(false);
    expect(isMastered(4)).toBe(true);
    expect(tokyoToday(new Date('2026-12-12T15:30:00Z'))).toBe('2026-12-13');
    expect(tokyoToday(new Date('2026-12-12T14:59:00Z'))).toBe('2026-12-12');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

describe('hàng đợi kết quả', () => {
  it('PRG-08: gửi theo lô tối đa 20, gửi được thì xóa khỏi hàng đợi', async () => {
    const q = createQueue(memoryStorage(), 'kl_queue');
    q.add(Array.from({ length: 25 }, (_, i) => ({ i })));
    const send = vi.fn(async () => true);
    await q.flush(send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toHaveLength(20);
    expect(send.mock.calls[1][0]).toHaveLength(5);
    expect(q.size()).toBe(0);
  });

  it('PRG-08: gửi lỗi thì giữ lại; dữ liệu còn sau khi tải lại trang', async () => {
    const store = memoryStorage();
    const q = createQueue(store, 'kl_queue');
    q.add([{ i: 1 }, { i: 2 }]);
    await q.flush(async () => false);
    await q.flush(async () => {
      throw new Error('mất mạng');
    });
    expect(q.size()).toBe(2);
    expect(createQueue(store, 'kl_queue').size()).toBe(2);
  });

  it('PRG-08: giữ tối đa 200 kết quả mới nhất; dữ liệu hỏng thì bắt đầu lại', () => {
    const store = memoryStorage();
    const q = createQueue(store, 'kl_queue');
    q.add(Array.from({ length: 230 }, (_, i) => ({ i })));
    expect(q.size()).toBe(200);
    expect(q.peek(1)[0]).toEqual({ i: 30 });
    store.setItem('kl_queue', '{hỏng');
    expect(createQueue(store, 'kl_queue').size()).toBe(0);
  });
});
