// SDD: mỗi tiêu chí chấp nhận trong specs/ phải có ít nhất một test mang mã của nó.
// Bỏ qua tiêu chí "(đã bỏ)", tiêu chí kiểm "thủ công", và tiêu chí nằm dưới mục "dự kiến" (chưa làm).
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

export function requiredIds(markdown) {
  const ids = [];
  let planned = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('#')) planned = /dự kiến/i.test(line);
    const m = line.match(/^\|\s*([A-Z]{2,5}-\d{2})\s*\|/);
    if (!m || planned || /\(đã bỏ\)/.test(line) || /thủ công\s*\|\s*$/.test(line)) continue;
    ids.push(m[1]);
  }
  return ids;
}

// "BLOG-02/03/04" trong tên test được tính là BLOG-02, BLOG-03, BLOG-04.
export function idsInTests(text) {
  const found = new Set();
  for (const m of text.matchAll(/\b([A-Z]{2,5})-(\d{2}(?:\/\d{2})*)/g)) for (const n of m[2].split('/')) found.add(`${m[1]}-${n}`);
  return found;
}

const specFiles = readdirSync(join(ROOT, 'specs')).filter((f) => f.endsWith('.md') && !f.startsWith('_') && f !== 'README.md');
const testText = walk(join(ROOT, 'tests'))
  .filter((f) => /\.(test|spec)\.js$/.test(f) && !f.endsWith('spec-coverage.test.js'))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');
const covered = idsInTests(testText);

describe('độ phủ spec', () => {
  it('có ít nhất một file spec', () => {
    expect(specFiles.length).toBeGreaterThan(0);
  });

  it.each(specFiles)('mọi tiêu chí trong specs/%s đều có test', (file) => {
    const ids = requiredIds(readFileSync(join(ROOT, 'specs', file), 'utf8'));
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.filter((id) => !covered.has(id))).toEqual([]);
  });

  it('mã tiêu chí không bị trùng giữa các spec', () => {
    const all = specFiles.flatMap((f) => [...readFileSync(join(ROOT, 'specs', f), 'utf8').matchAll(/^\|\s*([A-Z]{2,5}-\d{2})\s*\|/gm)].map((m) => m[1]));
    expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
  });

  it('bộ đọc spec bỏ qua mục dự kiến và tiêu chí đã bỏ', () => {
    const md = '## Tiêu chí\n| AB-01 | x | unit |\n| AB-02 | (đã bỏ) | unit |\n| AB-03 | y | thủ công |\n## Dự kiến\n| AB-04 | z | unit |';
    expect(requiredIds(md)).toEqual(['AB-01']);
    expect([...idsInTests("it('AB-01/02: ...')")]).toEqual(['AB-01', 'AB-02']);
  });
});
