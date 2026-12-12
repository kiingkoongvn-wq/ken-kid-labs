// Bọc handler do OpenNext tạo ra: giới hạn số lần đăng nhập trước khi tới Next.js.
import { rateLimit, type LimiterEnv } from './rate-limit.ts';

type ExecCtx = { waitUntil(p: Promise<unknown>): void; passThroughOnException?(): void };
type FetchHandler<E> = { fetch: (request: Request, env: E, ctx: ExecCtx) => Promise<Response> | Response };

export function createWorker<E>(next: FetchHandler<E>) {
  return {
    async fetch(request: Request, env: E, ctx: ExecCtx) {
      const limited = await rateLimit(request, env as unknown as LimiterEnv);
      if (limited) return limited;
      return next.fetch(request, env, ctx);
    },
  };
}
