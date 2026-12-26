// Lets Node's built-in TypeScript support load app files that import without the .ts extension (as Metro does).
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); } catch (e) {
    if (e?.code !== 'ERR_MODULE_NOT_FOUND' || !spec.startsWith('.')) throw e;
    for (const ext of ['.ts', '.tsx', '/index.ts']) { try { return await next(spec + ext, ctx); } catch {} }
    throw e;
  }
}`));
