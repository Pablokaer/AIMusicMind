// Runs the browser's layout code (public/js/core.js) on the server, so the server
// numbers display spots exactly the way the 3D map does.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

let cached = null;
export function loadCore() {
  if (cached) return cached;
  const src = readFileSync(resolve('public/js/core.js'), 'utf8');
  const ctx = { window: {}, localStorage: { getItem: () => null, setItem: () => {} }, setTimeout, Promise, console, Date, Math, JSON };
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'core.js' });
  cached = ctx.window.SM;
  return cached;
}
