// SND-01..04, SND-11 (specs/am-thanh.md): bảng tiếng, nhịp tiếng của đòn đánh, và bộ phát tiếng với Web Audio giả.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ELEMENTS, RESULT_SOUND, SOUNDS, schedule, strikeSounds } from '@/lib/game/sound.ts';
import { STEPS, TUNES, beatsAt, hz, lengthOf } from '@/lib/game/music.ts';
import { FIGHTERS, MONSTERS } from '@/components/battle/cast.ts';
import { fakeAudio } from '../helpers/audio.js';

const names = (cues) => cues.map((c) => `${c.name}@${c.at}`);
const hit = (x = {}) => strikeSounds({ by: 'me', element: 'fire', special: false, blocked: false, solid: true, ko: false, ...x });

describe('SND-01, SND-02: bảng tiếng', () => {
  it('SND-01: mọi tiếng ngắn, trong dải nghe được, không quá to', () => {
    for (const [name, voices] of Object.entries(SOUNDS)) {
      expect(voices.length, name).toBeGreaterThan(0);
      for (const v of voices) {
        expect(v.len, name).toBeGreaterThan(0);
        expect((v.at ?? 0) + v.len, name).toBeLessThanOrEqual(2);
        for (const f of [v.from, v.to ?? v.from]) {
          expect(f, name).toBeGreaterThanOrEqual(20);
          expect(f, name).toBeLessThanOrEqual(12000);
        }
        expect(v.gain, name).toBeGreaterThan(0);
        expect(v.gain, name).toBeLessThanOrEqual(1);
      }
    }
  });
  it('SND-01: không hai tiếng nào giống nhau', () => {
    const marks = Object.values(SOUNDS).map((voices) => voices.map((v) => v.from).join());
    expect(new Set(marks).size).toBe(marks.length);
  });
  it('SND-02: nguyên tố nào của chiến binh và quái vật cũng có tiếng đòn riêng', () => {
    const used = new Set([...Object.values(FIGHTERS), ...Object.values(MONSTERS)].flatMap((a) => [...a.moves, ...a.ults]).map((m) => m.element));
    expect([...used].sort()).toEqual([...ELEMENTS].sort());
    for (const e of ELEMENTS) expect(SOUNDS[`hit-${e}`], e).toBeTruthy();
  });
});

describe('SND-03: nhịp tiếng của đòn đánh', () => {
  it('SND-03: đòn thường: vung rồi trúng; bị đánh thêm hurt', () => {
    expect(names(hit())).toEqual(['whoosh@200', 'hit-fire@380']);
    expect(names(hit({ by: 'foe', element: 'ice' }))).toEqual(['whoosh@200', 'hit-ice@380', 'hurt@380']);
  });
  it('SND-03: tuyệt chiêu: charge, trúng, boom ở nhịp kết liễu của từng bản', () => {
    expect(names(hit({ special: true }))).toEqual(['charge@0', 'hit-fire@380', 'boom@960']);
    expect(names(hit({ special: true, solid: false }))).toEqual(['charge@0', 'hit-fire@500', 'boom@500']);
  });
  it('SND-03: đỡ được: block trước, đòn phản công lùi lại', () => {
    expect(names(hit({ blocked: true }))).toEqual(['block@100', 'whoosh@500', 'hit-fire@680']);
    expect(names(hit({ blocked: true, solid: false }))).toEqual(['block@380', 'whoosh@800', 'hit-fire@980']);
  });
  it('SND-03: hạ gục: ko sau nhịp trúng cuối, ở mọi kiểu đòn', () => {
    for (const special of [false, true]) for (const blocked of [false, true]) for (const solid of [false, true]) for (const by of ['me', 'foe']) {
      const cues = hit({ special, blocked, solid, by, ko: true });
      expect(cues.at(-1).name).toBe('ko');
      expect(cues.at(-1).at).toBeGreaterThan(Math.max(...cues.slice(0, -1).map((c) => c.at)));
    }
  });
});

describe('SND-04, SND-11: bộ phát tiếng', () => {
  let store;
  const load = () => import('@/components/sound.tsx');
  beforeEach(() => {
    vi.resetModules();
    store = new Map();
    vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) });
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } });
  });
  afterEach(() => vi.unstubAllGlobals());
  const browser = (Ctx, extra = {}) => vi.stubGlobal('window', { AudioContext: Ctx, localStorage: globalThis.localStorage, addEventListener() {}, ...extra });

  it('SND-01: schedule đặt đúng số lớp tiếng, đúng giờ bắt đầu', () => {
    const { Ctx, log } = fakeAudio();
    const ctx = new Ctx();
    schedule(ctx, ctx.destination, SOUNDS['hit-steel'], 5);
    expect(log.voices).toEqual(SOUNDS['hit-steel'].map((v) => v.from));
    expect(log.starts).toEqual(SOUNDS['hit-steel'].map((v) => 5 + (v.at ?? 0)));
  });
  it('SND-04: không có Web Audio, hay Web Audio báo lỗi, thì im lặng', async () => {
    browser(undefined);
    const a = await load();
    expect(() => a.play('correct')).not.toThrow();
    vi.resetModules();
    browser(class { constructor() { throw new Error('blocked'); } });
    const b = await load();
    expect(() => b.play('correct')).not.toThrow();
  });
  it('SND-04: chưa ai chạm vào trang thì không tạo AudioContext', async () => {
    const { Ctx, log } = fakeAudio();
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } });
    browser(Ctx);
    const { play } = await load();
    play('correct');
    expect(log.made).toBe(0);
  });
  it('SND-04: chờ mở khóa nhanh thì kêu, chờ lâu thì bỏ', async () => {
    for (const [wait, heard] of [[50, true], [900, false]]) {
      vi.resetModules();
      const { Ctx, log } = fakeAudio({ state: 'suspended' });
      browser(Ctx);
      const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
      const { play } = await load();
      play('correct');
      expect(log.voices).toEqual([]);
      now.mockReturnValue(1000 + wait);
      log.unlock();
      await Promise.resolve();
      await Promise.resolve();
      expect(log.voices.length > 0, `${wait} ms`).toBe(heard);
      now.mockRestore();
    }
  });
  it('SND-11: Mute tắt cả tiếng đang kêu, được nhớ ở kl_sound; bật lại thì xóa khóa', async () => {
    const { Ctx, log } = fakeAudio();
    browser(Ctx);
    const { play, setMuted } = await load();
    play('correct');
    const before = log.voices.length;
    expect(before).toBeGreaterThan(0);
    setMuted(true);
    expect(log.gains[0].gain.value).toBe(0);
    expect([...store]).toEqual([['kl_sound', 'off']]);
    play('wrong');
    expect(log.voices.length).toBe(before);
    vi.resetModules();
    const again = await load();
    again.play('wrong');
    expect(log.voices.length).toBe(before);
    again.setMuted(false);
    expect([...store]).toEqual([]);
    again.play('wrong');
    expect(log.voices.length).toBeGreaterThan(before);
  });
  it('SND-11: localStorage bị chặn thì Mute vẫn tắt tiếng', async () => {
    const { Ctx, log } = fakeAudio();
    const deny = () => { throw new Error('denied'); };
    browser(Ctx, { localStorage: { getItem: deny, setItem: deny, removeItem: deny } });
    const { play, setMuted } = await load();
    setMuted(true);
    play('correct');
    expect(log.voices).toEqual([]);
  });
});

it('SND-05: thắng, thua, hòa có ba tiếng riêng', () => {
  expect(RESULT_SOUND).toEqual({ won: 'win', lost: 'lose', draw: 'draw' });
  for (const name of Object.values(RESULT_SOUND)) expect(SOUNDS[name]).toBeDefined();
});

describe('SND-12: bản nhạc nền', () => {
  it('SND-12: bốn bản, mỗi vòng từ 12 giây, đủ ô nhịp, nốt nhỏ và trong dải nghe được, lặp đúng vòng', () => {
    expect(hz('A4')).toBe(440);
    expect(Object.keys(TUNES)).toEqual(['battle', 'boss', 'map', 'calm']);
    for (const [name, t] of Object.entries(TUNES)) {
      const total = lengthOf(t);
      expect(total * t.step, name).toBeGreaterThanOrEqual(12);
      expect(t.chords, name).toHaveLength(t.lead.length);
      for (const bar of [...t.lead, t.back]) expect(bar.split(' '), `${name}: ${bar}`).toHaveLength(STEPS);
      for (let n = 0; n < total; n++) {
        const beats = beatsAt(name, n);
        expect(beatsAt(name, n + total)).toEqual(beats);
        for (const b of beats) {
          expect(b.hz).toBeGreaterThanOrEqual(20);
          expect(b.hz).toBeLessThanOrEqual(12000);
          expect(b.gain).toBeLessThanOrEqual(0.12);
          expect(b.len).toBeGreaterThan(0.01);
        }
      }
    }
    expect(TUNES.boss.step).toBeLessThan(TUNES.battle.step);
    expect(new Set([TUNES.battle, TUNES.map, TUNES.calm].map((t) => t.lead.join())).size).toBe(3);
  });
});

describe('SND-14: bật, tắt nhạc nền', () => {
  let doc;
  let speech;
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    doc = { hidden: false };
    speech = { speaking: false };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  async function setup() {
    const { Ctx, log } = fakeAudio();
    vi.stubGlobal('window', { AudioContext: Ctx, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, speechSynthesis: speech, setInterval, clearInterval });
    return { ...(await import('@/components/sound.tsx')), log };
  }
  const grows = (log, ms = 1000) => {
    const before = log.music.length;
    vi.advanceTimersByTime(ms);
    return log.music.length > before;
  };
  it('SND-14: chờ có AudioContext mới chơi, Mute, thẻ ẩn, đang đọc to thì im, dừng là hết', async () => {
    const { startMusic, play, setMuted, log } = await setup();
    const stop = startMusic('battle');
    expect(grows(log)).toBe(false);
    expect(log.made).toBe(0);
    play('tap'); // cú chạm đầu tiên mở khóa
    expect(grows(log)).toBe(true);
    setMuted(true);
    expect(grows(log)).toBe(false);
    setMuted(false);
    expect(grows(log)).toBe(true);
    for (const [o, key] of [[doc, 'hidden'], [speech, 'speaking']]) {
      o[key] = true;
      expect(grows(log), key).toBe(false);
      o[key] = false;
      expect(grows(log), key).toBe(true);
    }
    stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(log.gains.some((g) => g.gain.value === 0)).toBe(true);
    expect(grows(log)).toBe(false);
  });
});
