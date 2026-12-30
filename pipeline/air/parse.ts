// iszz.azo.hr station list and hourly series → one reading per station (air-quality design §2, §3.3, §3.5).
import { o3HourIndex, subIndex } from '../../shared/aqi.ts';
import { fold } from '../../shared/slug.ts';
import type { AirStation, Pollutant, StationArea, StationKind } from '../../shared/types.ts';

/** One entry of eaqi/indeks (only the fields we use) */
export interface PortalStation {
  id: number;
  naziv: string;
  mreza: string | null;
  /** Latitude */
  x: number;
  /** Longitude */
  y: number;
  tipPostaje: string | null;
  tipPodrucja: string | null;
  aktivna: boolean;
  automatska: boolean;
  brojTvariZaIndeks: number | null;
}

/** eaqi/7: `vrijednost` holds [µg/m³, EU scale] per entry of `tvari` */
export interface PortalSeries {
  tvari: string[];
  podaci: { vrijeme: number; vrijednost: (number | null)[] }[];
}

/** What the pipeline stores between runs and in the fixture */
export interface AirBundle {
  v: 1;
  stations: PortalStation[];
  series: Record<string, PortalSeries>;
}

/** One entry of the hand-checked pipeline/air/stations.json (tools/geocode-stations.cjs) */
export interface StationPlace {
  id: number;
  /** Portal name, for people editing the file */
  name: string;
  address: string;
  district: string;
  lat: number;
  lon: number;
  /** "portal" when the address follows the portal's location description instead of OSM */
  from?: 'portal';
}
export type StationPlaces = ReadonlyMap<number, StationPlace>;
export const placesById = (list: StationPlace[]): StationPlaces => new Map(list.map(p => [p.id, p]));
/** A station with a current reading; `km` is added per location */
export type StationReading = Omit<AirStation, 'km'> & { lat: number; lon: number };

const HOUR = 3600;
export const READING_MAX_AGE = 6 * HOUR;
const POLLUTANT_MAX_LAG = 3 * HOUR;
export const SERIES_KEEP_ROWS = 24;

/** Order also breaks ties for the main pollutant */
export const POLLUTANTS: Pollutant[] = ['pm25', 'pm10', 'o3', 'no2', 'so2'];

const BY_NAME: Record<string, Pollutant> = { PM25: 'pm25', PM10: 'pm10', O3: 'o3', NO2: 'no2', SO2: 'so2' };
const KINDS: Record<string, StationKind> = {
  Pozadinska: 'background',
  Prometna: 'traffic',
  Industrijska: 'industrial',
};
const AREAS: Record<string, StationArea> = {
  Gradska: 'urban',
  Prigradska: 'suburban',
  Ruralna: 'rural',
  'Ruralno-regionalna': 'regional',
  'Ruralna u blizini grada': 'rural-near-city',
};
const STATE_NETWORK = 'Državna mreža za trajno praćenje kvalitete zraka';
const ACRONYMS = new Set(['LNG', 'AMP', 'INA', 'CGO', 'ŽCGO']);

/** "O₃" → "o3", "PM₂.₅" → "pm25"; null for anything else */
export function pollutantOf(name: string): Pollutant | null {
  const ascii = name.replace(/[₀-₉]/g, d => String(d.charCodeAt(0) - 0x2080)).replace(/[^A-Za-z0-9]/g, '');
  return BY_NAME[ascii.toUpperCase()] ?? null;
}

/** "ZAGREB-1" → "Zagreb-1", "Đorđićeva ulica (Poliklinika …)" → "Đorđićeva ulica" */
export function stationName(raw: string): string {
  const name = raw
    .replace(/\s+/g, ' ')
    .trim()
    .split(/([\s-]+)/)
    .map(part =>
      /^\p{Lu}{3,}$/u.test(part) && !ACRONYMS.has(part)
        ? part.charAt(0) + part.slice(1).toLocaleLowerCase('hr')
        : part.replace(/^\((\p{Lu}{3,})$/u, (_, w: string) => `(${w.charAt(0)}${w.slice(1).toLocaleLowerCase('hr')}`),
    )
    .join('');
  return name.length > 30 ? name.replace(/\s*\([^)]*\)$/, '') : name;
}

export function networkName(raw: string | null): string {
  const name = (raw ?? '').replace(/\s+/g, ' ').trim();
  return name === STATE_NETWORK ? 'State network' : name;
}

/** Stations whose series the pipeline fetches */
export const isMeasuring = (s: PortalStation) => s.aktivna && s.automatska && (s.brojTvariZaIndeks ?? 0) > 0;

/** Hourly concentrations per pollutant, oldest first: [utc s, µg/m³ or null] */
export function seriesValues(series: PortalSeries): Map<Pollutant, [number, number | null][]> {
  const out = new Map<Pollutant, [number, number | null][]>();
  const rows = [...series.podaci].sort((a, b) => a.vrijeme - b.vrijeme);
  series.tvari.forEach((name, i) => {
    const key = pollutantOf(name);
    if (!key) return;
    out.set(
      key,
      rows.map(r => {
        const v = r.vrijednost[2 * i];
        return [Math.round(r.vrijeme / 1000), typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : null];
      }),
    );
  });
  return out;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Latest values, US AQI and main pollutant of one station; null without PM or when older than 6 h.
 *  A station in `places` gets its district and is placed at its address; a new one keeps the portal point. */
export function readStation(
  s: PortalStation,
  series: PortalSeries | undefined,
  now: number,
  place?: StationPlace,
): StationReading | null {
  const lat = place?.lat ?? s.x;
  const lon = place?.lon ?? s.y;
  if (!series || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const values = seriesValues(series);
  const latest = new Map<Pollutant, [number, number]>();
  for (const [key, rows] of values) {
    for (let i = rows.length - 1; i >= 0; i--) {
      const [t, v] = rows[i] as [number, number | null];
      if (v !== null) {
        latest.set(key, [t, v]);
        break;
      }
    }
  }
  if (!latest.size) return null;
  const t = Math.max(...[...latest.values()].map(([at]) => at));
  if (now - t > READING_MAX_AGE) return null;

  const p: AirStation['p'] = {};
  for (const key of POLLUTANTS) {
    const hit = latest.get(key);
    if (!hit || hit[0] < t - POLLUTANT_MAX_LAG) continue;
    const [at, v] = hit;
    if (key === 'o3') {
      // 8 h mean (needs 6 of 8 hours); the 1 h value only counts from 125 ppb
      const window = (values.get('o3') ?? []).filter(([rt, rv]) => rt > at - 8 * HOUR && rt <= at && rv !== null);
      const hourly = o3HourIndex(v);
      if (window.length >= 6) {
        const mean = window.reduce((sum, [, rv]) => sum + (rv as number), 0) / window.length;
        p.o3 = [round1(mean), Math.max(subIndex('o3', mean), hourly ?? 0)];
      } else if (hourly !== null) {
        p.o3 = [round1(v), hourly];
      }
      continue;
    }
    p[key] = [round1(v), subIndex(key, v)];
  }
  if (!p.pm25 && !p.pm10) return null;

  let main: Pollutant = 'pm25';
  let aqi = -1;
  for (const key of POLLUTANTS) {
    const sub = p[key]?.[1];
    if (sub !== undefined && sub > aqi) {
      aqi = sub;
      main = key;
    }
  }
  const name = stationName(s.naziv);
  // "Omišalj LNG" in Omišalj: the name already says where it is
  const district = place?.district && !fold(name).includes(fold(place.district)) ? place.district : undefined;
  return {
    id: s.id,
    name,
    ...(district ? { district } : {}),
    kind: (s.tipPostaje && KINDS[s.tipPostaje]) || null,
    area: (s.tipPodrucja && AREAS[s.tipPodrucja]) || null,
    network: networkName(s.mreza),
    t,
    aqi,
    main,
    p,
    lat,
    lon,
  };
}

export function readBundle(bundle: AirBundle | null, now: number, places: StationPlaces = new Map()): StationReading[] {
  if (!bundle) return [];
  return bundle.stations.flatMap(s => readStation(s, bundle.series[s.id], now, places.get(s.id)) ?? []);
}

/** Newest reading hour in the bundle, utc s (fixtures and status.json) */
export function newestTime(bundle: AirBundle): number | null {
  let newest: number | null = null;
  for (const series of Object.values(bundle.series)) {
    for (const r of series.podaci) {
      if (r.vrijednost.some(v => v !== null)) newest = Math.max(newest ?? 0, Math.round(r.vrijeme / 1000));
    }
  }
  return newest;
}

/** Move every time by `delta` seconds (fixtures in dev). */
export function shiftBundle(bundle: AirBundle, delta: number): AirBundle {
  const series = Object.fromEntries(
    Object.entries(bundle.series).map(([id, s]) => [
      id,
      { ...s, podaci: s.podaci.map(r => ({ ...r, vrijeme: r.vrijeme + delta * 1000 })) },
    ]),
  );
  return { ...bundle, series };
}

/** Keep the last rows only; the reading needs at most 8 + 3 hours. */
export function trimSeries(series: PortalSeries): PortalSeries {
  const podaci = [...series.podaci].sort((a, b) => a.vrijeme - b.vrijeme).slice(-SERIES_KEEP_ROWS);
  return { tvari: series.tvari, podaci };
}

export function isSeries(x: unknown): x is PortalSeries {
  const s = x as PortalSeries;
  return !!s && Array.isArray(s.tvari) && Array.isArray(s.podaci);
}
