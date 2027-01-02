// Sổ khai báo API (specs/api.md).
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { API } from '../helpers/api.js';
import { PAGES } from '../e2e/pages.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const files = (dir, name) => readdirSync(ROOT + dir, { recursive: true }).filter((f) => name.test(f));

export function routes() {
  return files('app', /(^|\/)route\.ts$/).flatMap((f) => {
    const text = readFileSync(`${ROOT}app/${f}`, 'utf8');
    const methods = [...text.matchAll(/export (?:const|(?:async )?function) (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]);
    // Viết kiểu khác (export { x as GET }) thì không đọc được: đỏ thay vì bỏ qua.
    return (methods.length ? methods : ['KHÔNG ĐỌC ĐƯỢC']).map((m) => `${m} /${f.replace(/\/?route\.ts$/, '')}`);
  });
}

describe('sổ khai báo API', () => {
  it('API-01: mọi route có đúng một dòng khai báo', () => {
    expect(routes().sort()).toEqual(Object.keys(API).sort());
    for (const [k, a] of Object.entries(API)) {
      expect(['kid', 'home', 'page', 'open'], k).toContain(a.auth);
      if (a.auth === 'open') expect(a.vi?.length, `${k}: nêu vì sao ai cũng gọi được`).toBeGreaterThan(10);
    }
  });

  it('API-03: API ghi dữ liệu nêu trần lượng ghi và mã test gửi cùng lúc có thật', () => {
    const tests = ['it', 'st'].flatMap((d) => files(`tests/${d}`, /\.test\.js$/).map((f) => readFileSync(`${ROOT}tests/${d}/${f}`, 'utf8'))).join('\n');
    for (const [k, a] of Object.entries(API)) {
      // Method khác GET mà không ghi thì phải là đường mở có lý do.
      if (!k.startsWith('GET ') && !a.ghi) expect(a.auth, k).toBe('open');
      if (!a.ghi) continue;
      expect(a.tran?.length, `${k}: thiếu trần lượng ghi`).toBeGreaterThan(5);
      if (a.khongDem) expect(a.khongDem.length, k).toBeGreaterThan(20);
      else expect(tests, `${k}: không có test gửi cùng lúc ${a.dongThoi}`).toMatch(new RegExp(`it\\(['"\`]${a.dongThoi}: [^\\n]*(cùng lúc|song song)`));
    }
  });
});

describe('danh sách trang của bộ bấm loạn', () => {
  it('PHA-05: trang nào trong app/ cũng có', () => {
    const real = files('app', /(^|\/)page\.tsx$/).map((f) => `/${f.replace(/\/?page\.tsx$/, '')}`).sort();
    expect([...new Set(PAGES.map((p) => p.split('?')[0]))].sort()).toEqual(real);
  });
});
