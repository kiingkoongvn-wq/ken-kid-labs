// RDG-01..06: nội dung STEM Reading trong content/reading.json.
//
// Định dạng file (hợp đồng cho người soạn nội dung và implementer):
//   {
//     "space":      { "1": [ đoạn, … ], "2": [ … ], "3": [ … ] },
//     "technology": { … }, "body": { … }, "environment": { … }, "math_logic": { … }
//   }
//   đoạn = {
//     "id": "space_1_moon", "title": "Why the Moon changes shape",
//     "text": [ "đoạn văn 1", "đoạn văn 2", … ],                       // 2–4 chuỗi
//     "glossary": [ { "word": "orbit", "meaning": "path around a planet" }, … ],   // 0–4 mục
//     "questions": [ { "type": "detail", "question": "…", "choices": ["…", "…", "…", "…"], "answer": 2, "explanation": "…" }, … ]  // đúng 4 câu
//   }
// Mức "1" là B1 (90–140 từ), mức "2" là B2 (140–200 từ), mức "3" là B3 (200–280 từ, thêm ở giai đoạn Expert, EXP-20). `answer` là chỉ số trong `choices` GỐC (0-based).
// Thứ tự đoạn trong mỗi (chủ đề, mức) là một phần của dữ liệu (RDG-15: `p` là vị trí trong danh sách): chỉ thêm vào cuối.
// Phụ huynh phải đọc duyệt nội dung (đúng khoa học, hợp tuổi) trước khi merge: việc của người, không kiểm tự động ở đây.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const TOPICS = ['space', 'technology', 'body', 'environment', 'math_logic'];
const LEVELS = ['1', '2', '3'];
const TYPES = ['detail', 'vocabulary', 'inference', 'reasoning'];
// Đọc trong từng test: file chưa có thì chỉ test nội dung đỏ, không làm hỏng cả file.
const content = () => JSON.parse(readFileSync(new URL('../../content/reading.json', import.meta.url), 'utf8'));
const len = (s) => [...s].length;
const allPassages = (c) => TOPICS.flatMap((t) => LEVELS.flatMap((l) => (c[t][l] ?? []).map((p) => ({ where: `${t}/${l}/${p.id}`, level: l, p }))));
const allStrings = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(allStrings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...allStrings(x)]) : []);
const wordCount = (p) => p.text.join(' ').split(/\s+/).filter(Boolean).length;

describe('nội dung STEM Reading', () => {
  it('RDG-01: đúng 5 chủ đề, mỗi chủ đề đúng ba mức 1, 2 và 3, mỗi (chủ đề, mức) ít nhất 3 đoạn, tổng ít nhất 30', () => {
    const c = content();
    expect(Object.keys(c).sort()).toEqual([...TOPICS].sort());
    let total = 0;
    for (const t of TOPICS) {
      expect(Object.keys(c[t]).sort(), t).toEqual(LEVELS);
      for (const l of LEVELS) {
        expect(Array.isArray(c[t][l]), `${t}/${l}`).toBe(true);
        expect(c[t][l].length, `${t}/${l}`).toBeGreaterThanOrEqual(3);
        total += c[t][l].length;
      }
    }
    expect(total).toBeGreaterThanOrEqual(30);
  });

  it('RDG-01: mỗi đoạn có đúng các trường id, title, text, glossary, questions; id khớp ^[a-z0-9_]{1,40}$, title 1–60 ký tự', () => {
    const list = allPassages(content());
    expect(list.length).toBeGreaterThan(0);
    for (const { where, p } of list) {
      expect(Object.keys(p).sort(), where).toEqual(['glossary', 'id', 'questions', 'text', 'title']);
      expect(typeof p.id, where).toBe('string');
      expect(p.id, where).toMatch(/^[a-z0-9_]{1,40}$/);
      expect(typeof p.title, where).toBe('string');
      expect(len(p.title), where).toBeGreaterThanOrEqual(1);
      expect(len(p.title), where).toBeLessThanOrEqual(60);
    }
  });

  it('RDG-02: số từ 90–140 với mức 1, 140–200 với mức 2 và 200–280 với mức 3 (ghép các đoạn văn bằng một dấu cách, tách theo khoảng trắng)', () => {
    const list = allPassages(content());
    expect(list.length).toBeGreaterThan(0);
    for (const { where, level, p } of list) {
      const n = wordCount(p);
      const [lo, hi] = level === '1' ? [90, 140] : level === '2' ? [140, 200] : [200, 280];
      expect(n, `${where}: ${n} từ, mức ${level} phải trong ${lo}–${hi}`).toBeGreaterThanOrEqual(lo);
      expect(n, `${where}: ${n} từ, mức ${level} phải trong ${lo}–${hi}`).toBeLessThanOrEqual(hi);
    }
  });

  it('RDG-02: text là mảng 2–4 đoạn văn, mỗi đoạn là chuỗi 1–700 ký tự và không rỗng sau khi bỏ khoảng trắng', () => {
    for (const { where, p } of allPassages(content())) {
      expect(Array.isArray(p.text), where).toBe(true);
      expect(p.text.length, where).toBeGreaterThanOrEqual(2);
      expect(p.text.length, where).toBeLessThanOrEqual(4);
      for (const para of p.text) {
        expect(typeof para, where).toBe('string');
        expect(para.trim().length, where).toBeGreaterThan(0);
        expect(len(para), where).toBeGreaterThanOrEqual(1);
        expect(len(para), where).toBeLessThanOrEqual(700);
      }
    }
  });

  it('RDG-03: mỗi đoạn đúng 4 câu; mỗi câu có type hợp lệ, question, choices, answer, explanation đúng định dạng và độ dài', () => {
    const list = allPassages(content());
    expect(list.length).toBeGreaterThan(0);
    for (const { where, p } of list) {
      expect(Array.isArray(p.questions), where).toBe(true);
      expect(p.questions, where).toHaveLength(4);
      p.questions.forEach((q, i) => {
        const w = `${where} câu ${i + 1}`;
        expect(Object.keys(q).sort(), w).toEqual(['answer', 'choices', 'explanation', 'question', 'type']);
        expect(TYPES, w).toContain(q.type);
        expect(typeof q.question, w).toBe('string');
        expect(len(q.question), w).toBeGreaterThanOrEqual(1);
        expect(len(q.question), w).toBeLessThanOrEqual(120);
        expect(Array.isArray(q.choices), w).toBe(true);
        expect(q.choices, w).toHaveLength(4);
        for (const ch of q.choices) {
          expect(typeof ch, w).toBe('string');
          expect(len(ch), `${w}: ${ch}`).toBeGreaterThanOrEqual(1);
          expect(len(ch), `${w}: ${ch}`).toBeLessThanOrEqual(60);
        }
        expect(Number.isInteger(q.answer), w).toBe(true);
        expect(q.answer, w).toBeGreaterThanOrEqual(0);
        expect(q.answer, w).toBeLessThanOrEqual(3);
        expect(typeof q.explanation, w).toBe('string');
        expect(len(q.explanation), w).toBeGreaterThanOrEqual(1);
        expect(len(q.explanation), w).toBeLessThanOrEqual(140);
      });
    }
  });

  it('RDG-03: lựa chọn không trùng nhau trong một câu (không phân biệt hoa thường, bỏ khoảng trắng đầu cuối); explanation không rỗng và khác question', () => {
    for (const { where, p } of allPassages(content())) {
      for (const [i, q] of p.questions.entries()) {
        const w = `${where} câu ${i + 1}`;
        const norm = q.choices.map((x) => x.trim().toLowerCase());
        expect(new Set(norm).size, `${w}: lựa chọn trùng`).toBe(4);
        expect(norm.every((x) => x.length > 0), w).toBe(true);
        expect(q.explanation.trim().length, w).toBeGreaterThan(0);
        expect(q.explanation.trim(), w).not.toBe(q.question.trim());
      }
    }
  });

  it('RDG-03: trong 4 câu của một đoạn có ít nhất một câu detail và ít nhất một câu inference hoặc reasoning', () => {
    const list = allPassages(content());
    expect(list.length).toBeGreaterThan(0);
    for (const { where, p } of list) {
      const types = p.questions.map((q) => q.type);
      expect(types, `${where}: ${types}`).toContain('detail');
      expect(types.some((t) => t === 'inference' || t === 'reasoning'), `${where}: ${types}`).toBe(true);
    }
  });

  it('RDG-04: glossary có 0–4 mục { word, meaning }, word 1–30 ký tự, meaning 1–60 ký tự, không rỗng sau khi bỏ khoảng trắng', () => {
    const list = allPassages(content());
    expect(list.length).toBeGreaterThan(0);
    for (const { where, p } of list) {
      expect(Array.isArray(p.glossary), where).toBe(true);
      expect(p.glossary.length, where).toBeLessThanOrEqual(4);
      for (const g of p.glossary) {
        expect(Object.keys(g).sort(), where).toEqual(['meaning', 'word']);
        expect(typeof g.word, where).toBe('string');
        expect(typeof g.meaning, where).toBe('string');
        expect(g.word.trim().length, `${where}: word`).toBeGreaterThan(0);
        expect(g.meaning.trim().length, `${where}: meaning của ${g.word}`).toBeGreaterThan(0);
        expect(len(g.word), `${where}: ${g.word}`).toBeLessThanOrEqual(30);
        expect(len(g.meaning), `${where}: ${g.word}`).toBeLessThanOrEqual(60);
      }
    }
  });

  it('RDG-04: word không trùng nhau trong một đoạn và xuất hiện trong text của chính đoạn đó (không phân biệt hoa thường)', () => {
    const list = allPassages(content());
    expect(list.length).toBeGreaterThan(0);
    for (const { where, p } of list) {
      const body = p.text.join(' ').toLowerCase();
      const words = p.glossary.map((g) => g.word.trim().toLowerCase());
      expect(new Set(words).size, `${where}: word trùng`).toBe(words.length);
      for (const w of words) expect(body, `${where}: "${w}" phải có trong text của đoạn`).toContain(w);
    }
  });

  it('RDG-05: id không trùng trong cả file; title không trùng trong cả file', () => {
    const list = allPassages(content());
    expect(list.length).toBeGreaterThan(0);
    const ids = list.map(({ p }) => p.id);
    const titles = list.map(({ p }) => p.title);
    expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
    expect(titles.filter((x, i) => titles.indexOf(x) !== i)).toEqual([]);
  });

  it('RDG-05: không chuỗi nào có khoảng trắng thừa ở đầu hay cuối hoặc ký tự xuống dòng', () => {
    const strings = allStrings(content());
    expect(strings.length).toBeGreaterThan(0);
    expect(strings.filter((s) => s !== s.trim())).toEqual([]);
    expect(strings.filter((s) => /[\r\n]/.test(s))).toEqual([]);
    // Bộ lọc của test thật sự bắt được chuỗi xấu.
    for (const s of [' x', 'x ', 'a\nb', 'a\r', '\tx']) expect(s !== s.trim() || /[\r\n]/.test(s), JSON.stringify(s)).toBe(true);
  });

  it('RDG-06: không chuỗi nào chứa liên kết hay mã (http, www., ://, <, >), kể cả <script>', () => {
    const bad = /http|www\.|:\/\/|[<>]/i;
    const strings = allStrings(content());
    expect(strings.length).toBeGreaterThan(0);
    expect(strings.filter((s) => bad.test(s))).toEqual([]);
    // Bộ lọc của test thật sự bắt được chuỗi xấu.
    expect(['<script>alert(1)</script>', 'see https://x.test', 'www.example.test', 'a > b', 'ftp://x'].every((s) => bad.test(s))).toBe(true);
  });
});
