// BTL-26..28 (specs/battle.md): môn Tiếng Anh, Tiếng Việt trong Brain Battle và chỗ lưu kết quả.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { FAKE_ENV, KID_ID, mockFetch, req } from '../helpers/fake.js';
import { signKid } from '../../lib/server/profiles.ts';
import { handleAttempts } from '../../lib/server/progress.ts';
import { handleBattles } from '../../lib/server/battles.ts';
import { newBattle, answer, next, tick, toAttempts, toBattleRow, limitMs } from '../../lib/game/battle.ts';
import { battleWeakSpots, cleanBattles } from '../../lib/game/history.ts';

const json = (f) => JSON.parse(readFileSync(new URL(`../../content/${f}.json`, import.meta.url), 'utf8'));
const LEVELS = [1, 2, 3];
const all = (subject, level, seeds = 200) => Array.from({ length: seeds }, (_, i) => newBattle({ subject, level, seed: i + 1 }).questions);
afterEach(() => vi.restoreAllMocks());

describe('BTL-26: Tiếng Anh', () => {
  const memory = Object.values(json('memory')).flat();
  const glossary = (levels) => Object.values(json('reading')).flatMap((t) => levels.flatMap((l) => t[l].flatMap((p) => p.glossary)));
  const source = { 1: memory.map((p) => [p.word, p.clue]), 2: glossary(['1', '2']).map((g) => [g.word, g.meaning]), 3: glossary(['3']).map((g) => [g.word, g.meaning]) };
  const stem = (w) => w.toLowerCase().replace(/s$/, '');

  it('BTL-26: gợi ý và đáp án khớp kho gốc của mức đó; 4 từ, không trùng dạng số ít số nhiều, đáp án không nằm trong đề', () => {
    for (const level of LEVELS)
      for (const q of all('english', level).flat()) {
        const quoted = /“(.+)”/.exec(q.prompt)[1];
        const right = q.choices[q.answer];
        expect(source[level].some(([w, m]) => w === right && m === quoted), q.prompt).toBe(true);
        // Nghĩa giống hệt nhau ở hai từ thì chỉ được có một từ trong các lựa chọn.
        expect(q.choices.filter((c) => source[level].some(([w, m]) => w === c && m === quoted))).toEqual([right]);
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices.map(stem)).size, q.choices.join()).toBe(4);
        expect(q.prompt.toLowerCase().split(/[^a-z-]+/), q.prompt).not.toContain(right.toLowerCase());
        expect(q.why.join(' ').toLowerCase()).toContain(right.toLowerCase());
      }
  });
  it('BTL-26: đáp án không đứng cạnh từ nghĩa gần giống nó', () => {
    const pairs = [['Tree', 'Maple'], ['Tree', 'Bamboo'], ['Tree', 'Cherry blossom'], ['Moon', 'Satellite'], ['Sun', 'Star'], ['nerves', 'neurons'], ['emissions', 'greenhouse gases'], ['water vapor', 'evaporation'], ['divisors', 'factor'],
      // Hai agent review tìm ra (BH-20).
      ['Fog', 'Cloud'], ['Tongue', 'Nose'], ['Lungs', 'Nose'], ['bends', 'bounces'], ['rusts', 'rusted'], ['packets', 'byte'], ['packets', 'bit'], ['fossil fuels', 'non-renewable'],
      ['greenhouse gases', 'water vapor'], ['greenhouse gases', 'atmosphere'], ['pattern', 'multiples'], ['factors', 'multiples'], ['habitats', 'marshes'], ['Satellite', 'Rocket'], ['Meteor', 'Comet'],
      ['shadow', 'eclipse'], ['axis', 'orbit'], ['lungs', 'diaphragm'], ['memories', 'memory cells'], ['condensation', 'water vapor'], ['microphone', 'sensors'], ['router', 'antenna'], ['bleaching', 'fades'], ['destination', 'target']];
    for (const level of LEVELS)
      for (const q of all('english', level).flat())
        for (const pair of pairs)
            for (const [a, b] of [pair, [...pair].reverse()]) if (q.choices[q.answer] === a) expect(q.choices, q.prompt).not.toContain(b);
  });
  it('BTL-26: bỏ từ chỉ hiểu được trong bài đọc; câu ví dụ đứng riêng được và không quá dài', () => {
    for (const level of LEVELS)
      for (const q of all('english', level).flat()) {
        expect(['place', 'thin', 'curiosity', 'target', 'massive', 'keystone', 'slingshot', 'sieve']).not.toContain(q.choices[q.answer]);
        const example = q.why.find((w) => w.startsWith('Example: '));
        if (example) {
          expect(example).not.toMatch(/^Example: (This|That|These|Those|They|It|Its|Their)\b/);
          expect(example.length).toBeLessThanOrEqual(149);
        }
      }
  });
  it('BTL-26: mỗi trận đủ 5 chủ đề, đáp án đúng nằm ở mọi vị trí, 20 giây một câu', () => {
    for (const level of LEVELS) {
      const battles = all('english', level, 40);
      for (const qs of battles) expect(new Set(qs.map((q) => q.skill)).size).toBe(5);
      expect(new Set(battles.flat().map((q) => q.answer))).toEqual(new Set([0, 1, 2, 3]));
      expect(limitMs(newBattle({ subject: 'english', level, seed: 1 }))).toBe(20000);
    }
  });
});

describe('BTL-27: Tiếng Việt', () => {
  const books = [json('spelling'), json('spelling-2')];
  const bank = books.flatMap((b) => b.questions);
  const chapter = Object.fromEntries(books.flatMap((b) => b.monsters).map((m) => [m.id, m.chapter]));
  const strip = (w) => w.replace(/[.,!?;:"]/g, '');
  const RANGE = { 1: [1, 5], 2: [6, 9], 3: [11, 20] };

  it('BTL-27: đáp án khớp kho gốc, đúng chương của mức, giải thích có cách viết đúng', () => {
    const kinds = new Set();
    for (const level of LEVELS)
      for (const q of all('vietnamese', level).flat()) {
        const [from, to] = RANGE[level];
        const right = q.choices[q.answer];
        const find = /^Từ nào viết sai\? “(.+)”$/.exec(q.prompt);
        let raw;
        if (find) {
          raw = bank.find((x) => x.type === 'find' && x.text === find[1]);
          expect(right).toBe(raw.wrong);
          for (const c of q.choices) expect(raw.text.split(' ').map(strip)).toContain(c);
          expect(q.choices.length).toBe(4);
          expect(q.fix).toBe(raw.answer);
        } else {
          expect(q.prompt.split('___')).toHaveLength(2);
          raw = bank.find((x) => (x.type === 'pick' && x.text === q.prompt && x.answer === right) || (x.type === 'fill' && x.full === right && q.prompt.replace('___', right) === x.text.replace('_', x.answer)));
          expect(raw, q.prompt).toBeTruthy();
          expect(q.choices).toHaveLength(raw.options.length);
          for (const c of q.choices) expect(c).not.toContain('_');
          expect(q.fix).toBeUndefined();
          expect(q.prompt.toLowerCase().split(/[\s.,!?;:"]+/), q.prompt).not.toContain(right.toLowerCase());
        }
        kinds.add(raw.type);
        expect(q.why).toContain(raw.why);
        expect(chapter[raw.monster]).toBeGreaterThanOrEqual(from);
        expect(chapter[raw.monster]).toBeLessThanOrEqual(to);
        expect(q.skill).toBe(`vi_${raw.monster.replace(/-/g, '_')}`);
      }
    expect(kinds).toEqual(new Set(['pick', 'find', 'fill']));
  });
  it('BTL-27: mỗi trận đi qua đủ chương của mức', () => {
    for (const [level, n] of [[1, 5], [2, 4], [3, 10]]) for (const qs of all('vietnamese', level, 40)) expect(new Set(qs.map((q) => q.skill)).size).toBe(n);
  });
});

describe('BTL-28: lưu chung cơ sở dữ liệu', () => {
  const cookie = async () => `kl_kid=${await signKid(FAKE_ENV, KID_ID)}`;
  const play = (subject, level) => {
    let b = newBattle({ subject, level, seed: 3 });
    while (b.status === 'play') b = b.phase === 'reveal' ? next(b) : answer(tick(b, 200).battle, b.questions[b.round].answer).battle;
    return b;
  };
  const row = (subject, level = 1) => toBattleRow(play(subject, level), { id: '00000000-0000-4000-8000-000000000001', subject, fighter: 'ren', foe: 'drago', played_at: '2026-12-26T03:00:00.000Z' });
  const post = async (battles) => handleBattles(req('/api/battles', { method: 'POST', cookie: await cookie(), body: { id: KID_ID, battles } }), FAKE_ENV);

  it('BTL-28: mọi mức gửi được trận và từng câu; chỉ gửi vị trí lựa chọn, không gửi chữ', async () => {
    mockFetch(() => new Response(null, { status: 201 }));
    for (const subject of ['english', 'vietnamese'])
      for (const level of LEVELS) {
        const attempts = toAttempts(play(subject, level));
        for (const a of attempts) {
          expect(a.skill).toMatch(subject === 'english' ? /^battle\.en_[a-z_]+$/ : /^battle\.vi_[a-z_]+$/);
          expect(a.template).toBe(`battle.${subject}`);
          expect(a.answer).toMatch(/^[0-3]$/);
        }
        expect((await handleAttempts(req('/api/attempts', { method: 'POST', cookie: await cookie(), body: { attempts } }), FAKE_ENV)).status).toBe(200);
        expect((await post([row(subject, level)])).status).toBe(200);
      }
  });
  it('BTL-28: môn lạ bị 400, không ghi gì', async () => {
    const f = mockFetch(() => new Response(null, { status: 201 }));
    for (const subject of ['japanese', 'English', '<script>', '', null]) expect((await post([{ ...row('english'), subject }])).status, String(subject)).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
  it('BTL-28: migration 0012 chỉ nới ràng buộc môn của kid_battles', () => {
    const sql = readFileSync(new URL('../../supabase/migrations/0012_battle_subjects.sql', import.meta.url), 'utf8');
    const lines = sql.replace(/--.*$/gm, '').split(';').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    expect(lines).toEqual([
      'alter table public.kid_battles drop constraint if exists kid_battles_subject_check',
      "alter table public.kid_battles add constraint kid_battles_subject_check check (subject in ('math', 'science', 'mix', 'english', 'vietnamese'))",
    ]);
  });
  it('BTL-28: lịch sử giữ trận của môn mới, gọi tên chủ đề và lỗi hay sai của mọi chủ đề', () => {
    expect(cleanBattles([row('english'), row('vietnamese'), { ...row('english'), subject: 'x' }]).map((b) => b.subject)).toEqual(['english', 'vietnamese']);
    const wrong = (skill) => Array.from({ length: 3 }, () => ({ skill, correct: false }));
    expect(battleWeakSpots([...wrong('battle.en_animals'), ...wrong('battle.vi_nong_noc')]).map((w) => w.name)).toEqual(['Từ vựng tiếng Anh: động vật', 'Chính tả: l / n']);
    const skills = new Set(['english', 'vietnamese'].flatMap((s) => LEVELS.flatMap((l) => all(s, l, 30).flat().map((q) => q.skill))));
    for (const s of skills) expect(battleWeakSpots(wrong(`battle.${s}`)), s).toHaveLength(1);
  });
});
