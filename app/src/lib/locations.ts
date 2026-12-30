// Pure lookups over the DHMZ location list (loading lives in state/locations.ts).
import { fold } from '../../../shared/slug.ts';
import type { StaticLocation } from '../../../shared/types.ts';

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

// Names and counties repeat on every keystroke, so their folded form is computed once
const folded = new Map<string, string>();
const folds = (s: string) => {
  let f = folded.get(s);
  if (f === undefined) {
    f = fold(s);
    folded.set(s, f);
  }
  return f;
};

/** Diacritic-insensitive search; names starting with the query first (Requirement 10). */
export function search(list: StaticLocation[], query: string): StaticLocation[] {
  const q = fold(query.trim());
  const hits = q ? list.filter(l => folds(l.name).includes(q) || folds(l.county).includes(q)) : list;
  const starts = (l: StaticLocation) => (q && folds(l.name).startsWith(q) ? 0 : 1);
  return hits.toSorted((a, b) => starts(a) - starts(b) || collator.compare(a.name, b.name));
}
