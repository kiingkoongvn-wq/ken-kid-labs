// OPN-01: mọi tầng mở sẵn; bật lại khóa chỉ cần đổi một hằng số.
import { describe, it, expect } from 'vitest';
import { ALL_TIERS_OPEN, isTierOpen } from '../../lib/game/tiers.ts';

describe('isTierOpen', () => {
  it('OPN-01: ALL_TIERS_OPEN là true và mọi tầng 1–4 đều mở với mọi giá trị unlocked, kể cả giá trị lạ', () => {
    expect(ALL_TIERS_OPEN).toBe(true);
    for (const unlocked of [1, 2, 3, 4, 0, -1, NaN, undefined, null, '3', {}, Infinity])
      for (const tier of [1, 2, 3, 4]) expect(isTierOpen(tier, unlocked), `${tier}/${String(unlocked)}`).toBe(true);
  });
});
