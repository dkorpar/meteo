// Fail the build when the main JS bundle grows past its budget (Requirement 15.1).
// Usage: pnpm build && pnpm size
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 85;
const dist = new URL('../dist/', import.meta.url).pathname;
const gz = (path: string) => gzipSync(readFileSync(path)).length / 1024;

// The entry chunk is the one index.html loads
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const entry = html.match(/<script type="module"[^>]*src="[^"]*\/(assets\/[^"]+\.js)"/)?.[1];
if (!entry) throw new Error('No entry script in dist/index.html');

const files = readdirSync(join(dist, 'assets')).map(f => `assets/${f}`);
const row = (path: string) => `${gz(join(dist, path)).toFixed(1).padStart(6)} KB  ${path}`;
for (const f of files.filter(f => /\.(js|css)$/.test(f))) console.log(row(f));

const cold = ['index.html', entry, ...files.filter(f => f.endsWith('.css'))].reduce(
  (sum, f) => sum + gz(join(dist, f)),
  0,
);
const mainKb = gz(join(dist, entry));
console.log(`\nmain JS ${mainKb.toFixed(1)} KB gzipped (budget ${BUDGET_KB} KB)`);
console.log(
  `first paint transfer ~${cold.toFixed(1)} KB + one location file; precache total ${(dirSize(dist, /\/data\//) / 1024).toFixed(0)} KB raw`,
);
if (mainKb > BUDGET_KB) {
  console.error(`Main bundle over budget by ${(mainKb - BUDGET_KB).toFixed(1)} KB`);
  process.exit(1);
}

function dirSize(dir: string, skip: RegExp): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (skip.test(`${path}/`)) continue;
    const st = statSync(path);
    total += st.isDirectory() ? dirSize(path, skip) : st.size;
  }
  return total;
}
