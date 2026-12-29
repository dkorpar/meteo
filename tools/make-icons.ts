// One-off (macOS): render the app icons from Meteocons clear-day on the clear-sky background.
// Usage: node tools/make-icons.ts   (uses qlmanage + sips, both built into macOS)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pub = new URL('../app/public/', import.meta.url).pathname;
const sun = readFileSync(join(pub, 'icons/fill-static/clear-day.svg'), 'utf8').replace(
  '<svg ',
  '<svg x="166" y="166" width="692" height="692" ',
);
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#C2E2F8"/>${sun}</svg>`;

writeFileSync(join(pub, 'favicon.svg'), icon);
const dir = mkdtempSync(join(tmpdir(), 'meteo-icon-'));
const src = join(dir, 'icon.svg');
writeFileSync(src, icon);
execFileSync('qlmanage', ['-t', '-s', '1024', '-o', dir, src], { stdio: 'ignore' });
const big = join(dir, 'icon.svg.png');

for (const [name, size] of [
  ['pwa-512.png', 512],
  ['pwa-maskable-512.png', 512],
  ['pwa-192.png', 192],
  ['apple-touch-icon.png', 180],
] as const) {
  const out = join(dir, name);
  execFileSync('sips', ['-z', String(size), String(size), big, '--out', out], { stdio: 'ignore' });
  renameSync(out, join(pub, name));
  console.log(name, size);
}
