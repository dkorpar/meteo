// Save the current live feeds as pipeline/fixtures/{key}.xml.gz and the air data as air.json.gz (tests, offline dev).
// Usage: pnpm fixtures [--only air,obs]
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { AIR_KEY, fetchAir } from '../pipeline/air/fetch.ts';
import { fetchSource } from '../pipeline/fetch.ts';
import { SOURCES, USER_AGENT } from '../pipeline/sources.ts';

const { values: args } = parseArgs({ options: { only: { type: 'string' } } });
const only = args.only ? new Set(args.only.split(',')) : null;
const wanted = (key: string) => !only || only.has(key);

const dir = new URL('../pipeline/fixtures/', import.meta.url);
mkdirSync(dir, { recursive: true });

const deps = {
  fetch,
  sleep: (ms: number) => sleep(ms),
  now: () => Math.floor(Date.now() / 1000),
  readBody: () => null,
  writeBody: (key: string, body: string) =>
    writeFileSync(new URL(`${key}.${key === AIR_KEY ? 'json' : 'xml'}.gz`, dir), gzipSync(body, { level: 9 })),
  userAgent: USER_AGENT,
};

for (const source of SOURCES.filter(s => wanted(s.key))) {
  const result = await fetchSource(source, undefined, deps);
  console.log(
    source.key.padEnd(5),
    result.status.padEnd(8),
    result.detail,
    result.body ? `${result.body.length} chars` : '',
  );
}

if (wanted(AIR_KEY)) {
  const result = await fetchAir(undefined, deps);
  console.log('air  ', result.status.padEnd(8), result.detail);
}
