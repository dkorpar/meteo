// The 323 DHMZ locations, loaded as a separate chunk so the main bundle stays small.
import { useEffect, useState } from 'react';
import { fold } from '../../../shared/slug.ts';
import type { CountyMap, StaticLocation } from '../../../shared/types.ts';

let locations: StaticLocation[] | null = null;
let byCode: Map<string, StaticLocation> | null = null;
let pending: Promise<StaticLocation[]> | null = null;

export function loadLocations(): Promise<StaticLocation[]> {
  pending ??= import('../static/locations.json').then(m => {
    locations = m.default as StaticLocation[];
    byCode = new Map(locations.map(l => [l.code, l]));
    return locations;
  });
  return pending;
}

export function useLocations(): StaticLocation[] | null {
  const [list, setList] = useState(locations);
  useEffect(() => {
    if (!list) loadLocations().then(setList);
  }, [list]);
  return list;
}

export function useLocation(code: string): StaticLocation | undefined {
  const list = useLocations();
  return list ? byCode?.get(code) : undefined;
}

let counties: Promise<CountyMap> | null = null;
export const loadCounties = () => {
  counties ??= import('../static/counties.json').then(m => m.default as CountyMap);
  return counties;
};

/** Great-circle nearest location (Requirement 11.2). */
export function nearest(list: StaticLocation[], lat: number, lon: number): StaticLocation | undefined {
  const rad = Math.PI / 180;
  let best: StaticLocation | undefined;
  let bestA = Number.POSITIVE_INFINITY;
  for (const l of list) {
    const dLat = (l.lat - lat) * rad;
    const dLon = (l.lon - lon) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * rad) * Math.cos(l.lat * rad) * Math.sin(dLon / 2) ** 2;
    if (a < bestA) [best, bestA] = [l, a];
  }
  return best;
}

const collator = new Intl.Collator('hr');

/** Diacritic-insensitive search; names starting with the query first (Requirement 10). */
export function search(list: StaticLocation[], query: string): StaticLocation[] {
  const q = fold(query.trim());
  const hits = q ? list.filter(l => fold(l.name).includes(q) || fold(l.county).includes(q)) : [...list];
  const starts = (l: StaticLocation) => (q && fold(l.name).startsWith(q) ? 0 : 1);
  return hits.sort((a, b) => starts(a) - starts(b) || collator.compare(a.name, b.name));
}
