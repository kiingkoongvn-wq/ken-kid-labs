// SCI-01..03: nội dung Science Quiz trong content/science.json.
//
// Định dạng file (hợp đồng cho implementer):
//   {
//     "life":        { "1": [ câu, … ], "2": [ … ], "3": [ … ], "4": [ … ] },
//     "matter":      { … }, "earth_space": { … }, "body": { … }, "energy": { … }
//   }
//   câu = { "id": "life_1_cell", "question": "…", "choices": ["…", "…", "…", "…"], "answer": 2, "explanation": "…" }
// `answer` là chỉ số trong `choices` gốc (0-based). Khóa cấp trên cùng là đúng 5 chủ đề, mỗi chủ đề đúng 4 tầng "1".."4" (tầng 4 thêm ở giai đoạn Expert, EXP-05).
// Thứ tự câu trong mỗi (chủ đề, tầng) là một phần của dữ liệu (SCI-12: `q` là vị trí trong danh sách): chỉ thêm vào cuối.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const TOPICS = ['life', 'matter', 'earth_space', 'body', 'energy'];
const TIERS = ['1', '2', '3', '4'];
// Đọc trong từng test: file chưa có thì chỉ test nội dung đỏ, không làm hỏng cả file.
const content = () => JSON.parse(readFileSync(new URL('../../content/science.json', import.meta.url), 'utf8'));
const len = (s) => [...s].length;
const allQuestions = (c) => TOPICS.flatMap((t) => TIERS.flatMap((r) => (c[t][r] ?? []).map((q) => ({ where: `${t}/${r}/${q.id}`, q }))));
const allStrings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(allStrings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...allStrings(x)]) : []);

describe('nội dung Science Quiz', () => {
  it('SCI-01: đúng 5 chủ đề, mỗi chủ đề đúng 4 tầng, mỗi (chủ đề, tầng) ít nhất 12 câu, tổng ít nhất 180', () => {
    const c = content();
    expect(Object.keys(c).sort()).toEqual([...TOPICS].sort());
    let total = 0;
    for (const t of TOPICS) {
      expect(Object.keys(c[t]).sort(), t).toEqual(TIERS);
      for (const r of TIERS) {
        expect(Array.isArray(c[t][r]), `${t}/${r}`).toBe(true);
        expect(c[t][r].length, `${t}/${r}`).toBeGreaterThanOrEqual(12);
        total += c[t][r].length;
      }
    }
    expect(total).toBeGreaterThanOrEqual(180);
  });

  it('SCI-01: mỗi câu có id, question, choices, answer, explanation đúng định dạng và độ dài', () => {
    for (const { where, q } of allQuestions(content())) {
      expect(Object.keys(q).sort(), where).toEqual(['answer', 'choices', 'explanation', 'id', 'question']);
      expect(q.id, where).toMatch(/^[a-z0-9_]{1,40}$/);
      expect(typeof q.question, where).toBe('string');
      expect(len(q.question), where).toBeGreaterThanOrEqual(1);
      expect(len(q.question), where).toBeLessThanOrEqual(120);
      expect(Array.isArray(q.choices), where).toBe(true);
      expect([3, 4], where).toContain(q.choices.length);
      for (const ch of q.choices) {
        expect(typeof ch, where).toBe('string');
        expect(len(ch), `${where}: ${ch}`).toBeGreaterThanOrEqual(1);
        expect(len(ch), `${where}: ${ch}`).toBeLessThanOrEqual(50);
      }
      expect(Number.isInteger(q.answer), where).toBe(true);
      expect(q.answer, where).toBeGreaterThanOrEqual(0);
      expect(q.answer, where).toBeLessThan(q.choices.length);
      expect(typeof q.explanation, where).toBe('string');
      expect(len(q.explanation), where).toBeGreaterThanOrEqual(1);
      expect(len(q.explanation), where).toBeLessThanOrEqual(140);
    }
  });

  it('SCI-02: id không trùng trong cả file; lựa chọn không trùng nhau trong một câu; explanation không rỗng và khác question', () => {
    const qs = allQuestions(content());
    expect(qs.length).toBeGreaterThan(0);
    const ids = qs.map(({ q }) => q.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const { where, q } of qs) {
      const norm = q.choices.map((x) => x.trim().toLowerCase());
      expect(new Set(norm).size, `${where}: lựa chọn trùng`).toBe(norm.length);
      expect(q.explanation.trim().length, where).toBeGreaterThan(0);
      expect(q.explanation.trim(), where).not.toBe(q.question.trim());
    }
  });

  it('SCI-03: không chuỗi nào chứa liên kết hay mã (http, www., ://, <, >), kể cả <script>', () => {
    const bad = /http|www\.|:\/\/|[<>]/i;
    const strings = allStrings(content());
    expect(strings.length).toBeGreaterThan(0);
    expect(strings.filter((s) => bad.test(s))).toEqual([]);
    // Bộ lọc của test thật sự bắt được chuỗi xấu.
    expect(['<script>alert(1)</script>', 'see https://x.test', 'www.example.test', 'a > b'].every((s) => bad.test(s))).toBe(true);
  });
});
