// Mở sân tập một lần cho cả bộ test hệ thống.
import { startArena } from '../../scripts/san-tap.mjs';

export default async function setup({ provide }) {
  const arena = await startArena({ log: (m) => console.log(m) });
  const port = await serveSql(arena.sql);
  provide('arena', { url: arena.url, api: arena.api, sqlUrl: `http://127.0.0.1:${port.port}` });
  return async () => {
    await port.close();
    await arena.stop();
  };
}

// Test chạy ở tiến trình khác, nên câu SQL kiểm tra đi qua một cổng nhỏ chỉ nghe trên máy.
async function serveSql(sql) {
  const { createServer } = await import('node:http');
  const s = createServer((req, res) => {
    let text = '';
    req.on('data', (d) => (text += d)).on('end', () => {
      try {
        res.end(JSON.stringify({ rows: sql(text) }));
      } catch (e) {
        res.end(JSON.stringify({ error: e.message }));
      }
    });
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { port: s.address().port, close: () => new Promise((r) => { s.closeAllConnections(); s.close(r); }) };
}
