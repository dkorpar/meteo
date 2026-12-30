// Air-quality data from iszz.azo.hr: one station list call and one call per station, paced (air-quality Req 1).
import type { FetchDeps, FetchStatus } from '../fetch.ts';
import { AIR_BASE, AIR_REFRESH_S } from '../sources.ts';
import type { SourceState } from '../state.ts';
import { type AirBundle, isMeasuring, isSeries, type PortalSeries, type PortalStation, trimSeries } from './parse.ts';

export interface AirResult {
  bundle: AirBundle | null;
  status: FetchStatus;
  state: SourceState;
  detail: string;
}

export const AIR_KEY = 'air';
export const AIR_GAP_MS = 250;
export const AIR_RETRY_MS = 10_000;
const TIMEOUT_MS = 30_000;

export function parseBundle(body: string | null): AirBundle | null {
  if (!body) return null;
  try {
    const b = JSON.parse(body) as AirBundle;
    return b?.v === 1 && Array.isArray(b.stations) && b.series ? b : null;
  } catch {
    return null;
  }
}

/** GET JSON, one retry after 10 s ("Too many requests" is plain text, so it fails the parse too). */
async function getJson(url: string, deps: FetchDeps): Promise<unknown> {
  let last: unknown;
  for (const delay of [0, AIR_RETRY_MS]) {
    if (delay) await deps.sleep(delay);
    try {
      const res = await deps.fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': deps.userAgent },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`${res.status}`);
      return JSON.parse(text);
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export async function fetchAir(prev: SourceState | undefined, deps: FetchDeps): Promise<AirResult> {
  const stored = parseBundle(deps.readBody(AIR_KEY));
  const now = deps.now();
  if (stored && prev?.fetchedAt && now - prev.fetchedAt < AIR_REFRESH_S) {
    return { bundle: stored, status: 'unchanged', state: prev, detail: `refreshed ${now - prev.fetchedAt} s ago` };
  }
  const keep = (detail: string): AirResult => ({
    bundle: stored,
    status: stored ? 'stale' : 'missing',
    state: prev ?? {},
    detail,
  });

  let stations: PortalStation[];
  try {
    const list = await getJson(`${AIR_BASE}/indeks?h=0`, deps);
    if (!Array.isArray(list)) throw new Error('station list is not an array');
    stations = list as PortalStation[];
  } catch (error) {
    return keep(`station list: ${error instanceof Error ? error.message : String(error)}`);
  }

  const measuring = stations.filter(isMeasuring);
  const series: Record<string, PortalSeries> = {};
  let ok = 0;
  for (const s of measuring) {
    await deps.sleep(AIR_GAP_MS);
    try {
      const body = await getJson(`${AIR_BASE}/7?p=${s.id}&h=0`, deps);
      if (!isSeries(body)) throw new Error('unexpected series');
      series[s.id] = trimSeries(body);
      ok++;
    } catch {
      // Keep the previous series of this station
      const old = stored?.series[s.id];
      if (old) series[s.id] = old;
    }
  }
  const detail = `${ok}/${measuring.length} stations`;
  if (measuring.length && !ok) return keep(detail);

  const bundle: AirBundle = { v: 1, stations, series };
  deps.writeBody(AIR_KEY, JSON.stringify(bundle));
  return { bundle, status: 'fresh', state: { fetchedAt: now }, detail };
}
