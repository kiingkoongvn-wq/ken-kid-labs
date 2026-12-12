// Điểm vào của Cloudflare Worker (wrangler.jsonc > main). Next.js chạy qua handler do OpenNext tạo lúc build.
// @ts-ignore: .open-next/worker.js chỉ có sau khi build
import handler from '../.open-next/worker.js';
import { createWorker } from './app.ts';

export default createWorker(handler);
