import { describe, expect, it, vi } from 'vitest';
import { AIR_GAP_MS, AIR_RETRY_MS, fetchAir, parseBundle } from './air/fetch.ts';
import {
  type AirBundle,
  newestTime,
  type PortalSeries,
  type PortalStation,
  placesById,
  pollutantOf,
  readBundle,
  readStation,
  type StationPlace,
  type StationReading,
  stationName,
} from './air/parse.ts';
import places from './air/stations.json' with { type: 'json' };
import { airFor } from './build/air.ts';
import type { FetchDeps } from './fetch.ts';
import { AIR_REFRESH_S } from './sources.ts';
import { readFixture } from './state.ts';

const H = 3600;
const T = 1_798_621_200; // 30.12.2026 10:00 UTC

const station = (patch: Partial<PortalStation> = {}): PortalStation => ({
  id: 1,
  naziv: 'ZAGREB-1',
  mreza: 'Državna mreža za trajno praćenje kvalitete zraka',
  x: 45.8,
  y: 15.97,
  tipPostaje: 'Prometna',
  tipPodrucja: 'Gradska',
  aktivna: true,
  automatska: true,
  brojTvariZaIndeks: 4,
  ...patch,
});

/** rows: per hour (oldest first) the µg/m³ values in `tvari` order */
function series(tvari: string[], rows: (number | null)[][], end = T): PortalSeries {
  return {
    tvari,
    podaci: rows.map((values, i) => ({
      vrijeme: (end - (rows.length - 1 - i) * H) * 1000,
      vrijednost: values.flatMap(v => [v, v === null ? null : 0]),
    })),
  };
}

const ALL = ['O₃', 'PM₂.₅', 'NO₂', 'SO₂', 'PM₁₀'];

describe('air parsing', () => {
  it('maps pollutants by name', () => {
    expect(['O₃', 'PM₂.₅', 'NO₂', 'SO₂', 'PM₁₀', 'PM2.5', 'CO'].map(pollutantOf)).toEqual([
      'o3',
      'pm25',
      'no2',
      'so2',
      'pm10',
      'pm25',
      null,
    ]);
  });

  it('reads the latest values, the AQI and the main pollutant, in any tvari order', () => {
    const shuffled = series(['PM₁₀', 'NO₂', 'PM₂.₅'], [[57.642, 57, 41.257]]);
    expect(readStation(station(), shuffled, T)).toMatchObject({
      name: 'Zagreb-1',
      kind: 'traffic',
      area: 'urban',
      network: 'State network',
      t: T,
      aqi: 115,
      main: 'pm25',
      p: { pm25: [41.3, 115], pm10: [57.6, 52], no2: [57, 27] },
    });
  });

  it('takes the last non-empty value and drops pollutants 3 h behind the newest', () => {
    const s = series(ALL.slice(1, 3), [
      [20, 40],
      [null, 50],
      [null, 60],
      [null, 70],
      [null, 80],
      [null, null],
    ]);
    // PM2.5 is 4 h older than NO₂, so only NO₂ would remain: no PM, no reading
    expect(readStation(station(), s, T)).toBeNull();
    const fresh = series(ALL.slice(1, 3), [
      [20, 40],
      [null, 50],
      [null, null],
    ]);
    expect(readStation(station(), fresh, T)?.p).toEqual({ pm25: [20, 71], no2: [50, 25] });
  });

  it('skips stations without PM, without data or older than 6 h', () => {
    expect(readStation(station(), series(['O₃', 'NO₂'], [[60, 40]]), T)).toBeNull();
    expect(readStation(station(), series(ALL, [[null, null, null, null, null]]), T)).toBeNull();
    expect(readStation(station(), series(['PM₁₀'], [[30]], T - 7 * H), T)).toBeNull();
  });

  it('uses the 8 h ozone mean with at least 6 hours', () => {
    const o3 = (values: (number | null)[]) =>
      readStation(
        station(),
        series(
          ['O₃', 'PM₁₀'],
          values.map(v => [v, 10]),
        ),
        T,
      )?.p.o3;
    expect(o3([40, 40, 40, 40, 40, 60, 60, 60])).toEqual([47.5, 21]);
    expect(o3([null, null, null, 40, 40, 40, 40, 40])).toBeUndefined();
    // 0.13 ppm in the last hour counts even without a full 8 h window
    expect(o3([null, null, null, null, null, null, null, 260])).toEqual([260, 107]);
  });

  it('treats negative values as 0', () => {
    expect(readStation(station(), series(['PM₁₀'], [[-2]]), T)?.p.pm10).toEqual([0, 0]);
  });

  it.each([
    ['ZAGREB-1', 'Zagreb-1'],
    ['OPUZEN (Delta Neretve)', 'Opuzen (Delta Neretve)'],
    ['VELA STRAŽA (Dugi otok)', 'Vela Straža (Dugi otok)'],
    ['HUM (otok Vis)', 'Hum (otok Vis)'],
    ['Omišalj LNG', 'Omišalj LNG'],
    ['AMS1 Kaštel Sućurac', 'AMS1 Kaštel Sućurac'],
    ['Lučka uprava Split ', 'Lučka uprava Split'],
    ['Đorđićeva ulica (Poliklinika za zaštitu djece i mladih Grada Zagreba)', 'Đorđićeva ulica'],
  ])('cleans the station name %s', (raw, name) => {
    expect(stationName(raw)).toBe(name);
  });

  it('takes the district and the point from the station file', () => {
    const pm = series(['PM₁₀'], [[20]]);
    const place: StationPlace = {
      id: 1,
      name: 'ZAGREB-1',
      address: 'Miramarska cesta, 10000 Zagreb',
      district: 'Trnje',
      lat: 45.81,
      lon: 15.98,
    };
    expect(readStation(station(), pm, T, place)).toMatchObject({ district: 'Trnje', lat: 45.81, lon: 15.98 });
    // A new station: no district, the portal point
    const fresh = readStation(station(), pm, T);
    expect(fresh).toMatchObject({ lat: 45.8, lon: 15.97 });
    expect(fresh).not.toHaveProperty('district');
    // The name already says where it is
    const lng = readStation(station({ naziv: 'Omišalj LNG' }), pm, T, { ...place, district: 'Omišalj' });
    expect(lng).not.toHaveProperty('district');
  });
  it('has a checked address and district for every station in the fixture', () => {
    const list = places as StationPlace[];
    expect(placesById(list).size).toBe(list.length);
    for (const p of list) {
      expect(p.address.trim()).not.toBe('');
      expect(p.district.trim()).not.toBe('');
      // Croatia's bounding box
      expect(p.lat).toBeGreaterThan(42.3);
      expect(p.lat).toBeLessThan(46.6);
      expect(p.lon).toBeGreaterThan(13.4);
      expect(p.lon).toBeLessThan(19.5);
    }
    const bundle = parseBundle(readFixture(new URL('./fixtures/', import.meta.url).pathname, 'air', 'json'));
    const known = placesById(list);
    // A new portal station: run tools/geocode-stations.cjs and check the result
    expect((bundle as AirBundle).stations.filter(s => !known.has(s.id)).map(s => s.naziv)).toEqual([]);
  });
  it('reads the captured fixture', () => {
    const bundle = parseBundle(readFixture(new URL('./fixtures/', import.meta.url).pathname, 'air', 'json'));
    expect(bundle).not.toBeNull();
    const readings = readBundle(bundle, newestTime(bundle as AirBundle) as number);
    expect(readings.length).toBeGreaterThan(20);
    for (const r of readings) {
      expect(r.p.pm25 || r.p.pm10).toBeTruthy();
      expect(r.aqi).toBe(Math.max(...Object.values(r.p).map(v => v[1])));
    }
  });
});

const reading = (id: number, kind: StationReading['kind'], lat: number, aqi = 50): StationReading => ({
  id,
  name: `S${id}`,
  ...(id === 2 ? { district: 'Trnje' } : {}),
  kind,
  area: 'urban',
  network: 'State network',
  t: T,
  aqi,
  main: 'pm25',
  p: { pm25: [10, aqi] },
  lat,
  lon: 16,
});
// 0.01° latitude ≈ 1.11 km
const at = (km: number) => 45 + km / 111.2;

describe('stations per location', () => {
  it('prefers a background station within 10 km over a nearer traffic station', () => {
    const air = airFor([reading(1, 'traffic', at(1)), reading(2, 'background', at(3))], 45, 16);
    expect(air.map(s => [s.id, s.km, s.district])).toEqual([
      [2, 3, 'Trnje'],
      [1, 1, undefined],
    ]);
  });

  it('falls back to the nearest station of any kind', () => {
    const air = airFor([reading(1, 'industrial', at(4)), reading(2, 'background', at(12))], 45, 16);
    expect(air.map(s => s.id)).toEqual([1, 2]);
  });

  it('keeps at most 6 stations within 20 km', () => {
    const many = Array.from({ length: 9 }, (_, i) => reading(i + 1, 'traffic', at(i * 3)));
    expect(airFor(many, 45, 16).map(s => s.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(airFor([reading(1, 'background', at(21))], 45, 16)).toEqual([]);
  });
});

describe('fetchAir', () => {
  const list = [station({ id: 1 }), station({ id: 2 }), station({ id: 3, brojTvariZaIndeks: 0 })];
  const good = series(['PM₁₀'], [[20]]);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  function deps(handler: (url: string) => Response | Error, stored: AirBundle | null = null, now = T) {
    const bodies = new Map<string, string>(stored ? [['air', JSON.stringify(stored)]] : []);
    const fetchMock = vi.fn(async (url: string) => {
      const r = handler(url);
      if (r instanceof Error) throw r;
      return r;
    });
    const sleep = vi.fn(async (_ms: number) => {});
    const d: FetchDeps = {
      fetch: fetchMock as unknown as typeof fetch,
      sleep,
      now: () => now,
      readBody: key => bodies.get(key) ?? null,
      writeBody: (key, body) => bodies.set(key, body),
      userAgent: 'test',
    };
    return { d, fetchMock, sleep, bodies };
  }

  it('fetches the list and each measuring station, paced', async () => {
    const { d, fetchMock, sleep } = deps(url => (url.includes('indeks') ? json(list) : json(good)));
    const r = await fetchAir(undefined, d);
    expect(r.status).toBe('fresh');
    expect(r.detail).toBe('2/2 stations');
    expect(fetchMock.mock.calls.map(c => c[0])).toEqual([
      'https://iszz.azo.hr/iskzl/rs/eaqi/indeks?h=0',
      'https://iszz.azo.hr/iskzl/rs/eaqi/7?p=1&h=0',
      'https://iszz.azo.hr/iskzl/rs/eaqi/7?p=2&h=0',
    ]);
    expect(sleep.mock.calls.map(c => c[0])).toEqual([AIR_GAP_MS, AIR_GAP_MS]);
    expect(r.state.fetchedAt).toBe(T);
    expect(Object.keys(r.bundle?.series ?? {})).toEqual(['1', '2']);
  });

  it('skips the refresh when the last one is recent', async () => {
    const stored: AirBundle = { v: 1, stations: list, series: { 1: good } };
    const { d, fetchMock } = deps(() => json(list), stored);
    const r = await fetchAir({ fetchedAt: T - AIR_REFRESH_S + 60 }, d);
    expect(r.status).toBe('unchanged');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retries "Too many requests" once and keeps the old series of a failing station', async () => {
    const old = series(['PM₁₀'], [[99]]);
    const stored: AirBundle = { v: 1, stations: list, series: { 2: old } };
    let first = true;
    const { d, sleep } = deps(url => {
      if (url.includes('indeks')) return json(list);
      if (url.includes('p=1')) {
        if (first) {
          first = false;
          return new Response('Too many requests', { status: 200 });
        }
        return json(good);
      }
      return new Error('reset');
    }, stored);
    const r = await fetchAir({ fetchedAt: T - AIR_REFRESH_S - 1 }, d);
    expect(r.detail).toBe('1/2 stations');
    expect(r.bundle?.series[1]).toEqual(good);
    expect(r.bundle?.series[2]).toEqual(old);
    expect(sleep.mock.calls.filter(c => c[0] === AIR_RETRY_MS)).toHaveLength(2);
  });

  it('keeps the stored bundle when the list fails, and has nothing without one', async () => {
    const stored: AirBundle = { v: 1, stations: list, series: { 1: good } };
    const down = () => new Response('Too many requests', { status: 429 });
    expect((await fetchAir(undefined, deps(down, stored).d)).status).toBe('stale');
    const none = await fetchAir(undefined, deps(down).d);
    expect(none).toMatchObject({ status: 'missing', bundle: null });
    expect(readBundle(none.bundle, T)).toEqual([]);
  });
});
