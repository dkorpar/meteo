// Fetch the DHMZ feeds and the air-quality data, and write one JSON file per location.
// Usage: pnpm pipeline [--fixtures] [--out app/public/data] [--cache .cache]
import { appendFileSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import type { SourceStatus, StaticLocation } from '../shared/types.ts';
import { type AirResult, fetchAir, parseBundle } from './air/fetch.ts';
import { newestTime, placesById, readBundle, type StationPlace, shiftBundle } from './air/parse.ts';
import { buildOutput, type Inputs, shiftInputs } from './build/output.ts';
import { writeOutput } from './build/write.ts';
import { type FetchResult, fetchSource } from './fetch.ts';
import { type CapFile, parseCap } from './parse/cap.ts';
import { parseForecast7d } from './parse/forecast7d.ts';
import { parseObservations } from './parse/observations.ts';
import { SOURCES, type SourceKey, USER_AGENT } from './sources.ts';
import { openStore, readFixture } from './state.ts';

const { values: args } = parseArgs({
  options: {
    fixtures: { type: 'boolean', default: false },
    out: { type: 'string', default: 'app/public/data' },
    cache: { type: 'string', default: '.cache' },
  },
});

const nowSec = () => Math.floor(Date.now() / 1000);
const locations = JSON.parse(
  readFileSync(new URL('../app/src/static/locations.json', import.meta.url), 'utf8'),
) as StaticLocation[];
const stationPlaces = placesById(
  JSON.parse(readFileSync(new URL('./air/stations.json', import.meta.url), 'utf8')) as StationPlace[],
);

async function load(): Promise<{ results: Map<SourceKey, FetchResult>; air: AirResult }> {
  const results = new Map<SourceKey, FetchResult>();
  if (args.fixtures) {
    const dir = new URL('./fixtures/', import.meta.url).pathname;
    for (const s of SOURCES) {
      const body = readFixture(dir, s.key);
      results.set(s.key, { body, status: body ? 'unchanged' : 'missing', state: {}, detail: 'fixture' });
    }
    const bundle = parseBundle(readFixture(dir, 'air', 'json'));
    return { results, air: { bundle, status: bundle ? 'unchanged' : 'missing', state: {}, detail: 'fixture' } };
  }

  const store = openStore(args.cache);
  const deps = {
    fetch,
    sleep: (ms: number) => sleep(ms),
    now: nowSec,
    readBody: store.readBody,
    writeBody: store.writeBody,
    userAgent: USER_AGENT,
  };
  // Different hosts, so the paced air requests run alongside the DHMZ downloads
  const [air] = await Promise.all([
    fetchAir(store.state.sources.air, deps),
    ...SOURCES.map(async s => {
      const result = await fetchSource(s, store.state.sources[s.key], deps);
      store.state.sources[s.key] = result.state;
      results.set(s.key, result);
    }),
  ]);
  store.state.sources.air = air.state;
  store.save();
  return { results, air };
}

const { results, air } = await load();
for (const s of SOURCES) {
  const r = results.get(s.key);
  console.log(`${s.key.padEnd(5)} ${r?.status.padEnd(9)} ${r?.detail}`);
}
console.log(`air   ${air.status.padEnd(9)} ${air.detail}`);

const body = (key: SourceKey) => results.get(key)?.body ?? null;
const forecastXml = body('7d');
if (!forecastXml) {
  console.error('7d forecast unavailable and no stored copy: nothing to deploy');
  process.exit(1);
}

const caps: (CapFile | null)[] = (['cap0', 'cap1', 'cap2'] as const).map(k => {
  const xml = body(k);
  return xml ? parseCap(xml) : null;
});
const obsXml = body('obs');

const now = nowSec();
let airBundle = air.bundle;
if (args.fixtures && airBundle) {
  // Move the newest air hour to the last full hour, so the readings look current
  const newest = newestTime(airBundle);
  if (newest !== null) airBundle = shiftBundle(airBundle, Math.floor(now / 3600) * 3600 - newest);
}
let inputs: Inputs = {
  forecast: parseForecast7d(forecastXml),
  caps,
  obs: obsXml ? parseObservations(obsXml) : null,
  air: readBundle(airBundle, now, stationPlaces),
};

if (args.fixtures) {
  // Shift by whole days so the first step is within the last 24 h and day/night icons stay right
  const first = Math.min(...[...inputs.forecast.steps.values()].map(s => s[0]?.[0] ?? Infinity));
  const days = Math.floor((now - first) / 86400);
  inputs = shiftInputs(inputs, days * 86400);
  console.log(`fixtures shifted by ${days} day(s)`);
}

const versions: Record<SourceKey, string | null> = {
  '7d': `run ${inputs.forecast.runHour}, issued ${new Date(inputs.forecast.issued * 1000).toISOString()}`,
  cap0: caps[0]?.identifier ?? null,
  cap1: caps[1]?.identifier ?? null,
  cap2: caps[2]?.identifier ?? null,
  obs: inputs.obs ? new Date(inputs.obs.t * 1000).toISOString() : null,
};
const airNewest = airBundle ? newestTime(airBundle) : null;
const sources: Record<string, SourceStatus> = Object.fromEntries([
  ...SOURCES.map(s => {
    const r = results.get(s.key);
    return [
      s.key,
      {
        version: versions[s.key],
        fetchedAt: r?.state.fetchedAt ?? null,
        stale: r?.status !== 'fresh' && r?.status !== 'unchanged',
      },
    ];
  }),
  [
    'air',
    {
      version: airNewest === null ? null : `${new Date(airNewest * 1000).toISOString()}, ${inputs.air.length} stations`,
      fetchedAt: air.state.fetchedAt ?? null,
      stale: air.status !== 'fresh' && air.status !== 'unchanged',
    },
  ],
]);

const { output, missing } = buildOutput(inputs, locations, now, sources);
if (missing.length) console.warn(`no forecast for ${missing.length} location(s): ${missing.join(', ')}`);
const written = writeOutput(args.out, output);
console.log(
  `wrote ${written.files} files (${Math.round(written.bytes / 1024)} KB) to ${args.out}; largest ${written.largest.path} ${written.largest.bytes} B`,
);
console.log(`output-hash ${written.hash}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `hash=${written.hash}\n`);
