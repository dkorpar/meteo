// Save the current live DHMZ feeds as pipeline/fixtures/{key}.xml.gz (for tests and offline dev).
// Usage: pnpm fixtures
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import { fetchSource } from '../pipeline/fetch.ts';
import { SOURCES, USER_AGENT } from '../pipeline/sources.ts';

const dir = new URL('../pipeline/fixtures/', import.meta.url);
mkdirSync(dir, { recursive: true });

for (const source of SOURCES) {
  const result = await fetchSource(source, undefined, {
    fetch,
    sleep: ms => sleep(ms),
    now: () => Math.floor(Date.now() / 1000),
    readBody: () => null,
    writeBody: (key, body) => writeFileSync(new URL(`${key}.xml.gz`, dir), gzipSync(body, { level: 9 })),
    userAgent: USER_AGENT,
  });
  console.log(
    source.key.padEnd(5),
    result.status.padEnd(8),
    result.detail,
    result.body ? `${result.body.length} chars` : '',
  );
}
