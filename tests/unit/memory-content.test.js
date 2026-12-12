// MEM-01, MEM-02: nội dung thẻ Memory Match trong content/memory.json.
//
// Định dạng file (hợp đồng cho implementer):
//   {
//     "planets": [ { "id": "mars", "word": "Mars", "emoji": "🔴", "fact": "…", "clue": "…" }, … ],
//     "animals": [ … ], "body": [ … ], "weather": [ … ], "plants": [ … ]
//   }
// Khóa cấp trên cùng là đúng 5 chủ đề; mỗi chủ đề là một mảng cặp. Tên hiển thị của chủ đề nằm trong code.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const THEMES = ['planets', 'animals', 'body', 'weather', 'plants'];
// Đọc trong từng test: file chưa có thì chỉ test nội dung đỏ, không làm hỏng cả file.
const content = () => JSON.parse(readFileSync(new URL('../../content/memory.json', import.meta.url), 'utf8'));
const len = (s) => [...s].length; // đếm theo ký tự (code point), emoji không bị tính đôi
const allStrings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(allStrings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...allStrings(x)]) : []);

describe('nội dung Memory Match', () => {
  it('MEM-01: đúng 5 chủ đề, mỗi chủ đề ít nhất 10 cặp', () => {
    const c = content();
    expect(Object.keys(c).sort()).toEqual([...THEMES].sort());
    for (const t of THEMES) {
      expect(Array.isArray(c[t]), t).toBe(true);
      expect(c[t].length, t).toBeGreaterThanOrEqual(10);
    }
  });

  it('MEM-01: mỗi cặp có id, word, emoji, fact, clue đúng định dạng và độ dài; id không trùng trong cả file', () => {
    const c = content();
    const ids = [];
    for (const t of THEMES) {
      for (const p of c[t]) {
        const where = `${t}/${p.id}`;
        expect(Object.keys(p).sort(), where).toEqual(['clue', 'emoji', 'fact', 'id', 'word']);
        expect(p.id, where).toMatch(/^[a-z0-9_]{1,30}$/);
        expect(p.word, where).toMatch(/^[A-Za-z -]{1,30}$/);
        expect(p.word.trim(), where).toBe(p.word);
        expect(typeof p.emoji, where).toBe('string');
        expect(p.emoji.trim().length, where).toBeGreaterThan(0);
        expect(len(p.emoji), where).toBeLessThanOrEqual(8);
        expect(len(p.fact), where).toBeGreaterThanOrEqual(1);
        expect(len(p.fact), where).toBeLessThanOrEqual(90);
        expect(len(p.clue), where).toBeGreaterThanOrEqual(1);
        expect(len(p.clue), where).toBeLessThanOrEqual(60);
        ids.push(p.id);
      }
    }
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('MEM-02: không chuỗi nào chứa liên kết hay mã (http, www., ://, <, >), kể cả <script>', () => {
    const bad = /http|www\.|:\/\/|[<>]/i;
    const hits = allStrings(content()).filter((s) => bad.test(s));
    expect(hits).toEqual([]);
    // Bộ lọc của test thật sự bắt được chuỗi xấu.
    expect(['<script>alert(1)</script>', 'see https://x.test', 'www.example.test'].every((s) => bad.test(s))).toBe(true);
  });

  it('MEM-02: clue không chứa chính word của cặp (không phân biệt hoa thường)', () => {
    const c = content();
    const leaks = THEMES.flatMap((t) => c[t].filter((p) => p.clue.toLowerCase().includes(p.word.toLowerCase())).map((p) => `${t}/${p.id}`));
    expect(leaks).toEqual([]);
  });
});
