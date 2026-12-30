// The location's own hrvatska_n station, matched by name (spec day-detail, design §2). Never by distance.
import { fold } from '../../shared/slug.ts';
import type { Own } from '../../shared/types.ts';
import type { Observations, Station } from '../parse/observations.ts';

/** Same place under another name; Osijek is left out on purpose (RC Osijek-Čepin is 12 km away) */
const ALIASES: Record<string, string> = {
  SPLIT: 'Split-Marjan',
  'ZRAČNA LUKA ZAGREB': 'Zagreb-aerodrom',
  'ZRAČNA LUKA SPLIT': 'Split-aerodrom',
  'ZRAČNA LUKA ZADAR': 'Zadar-aerodrom',
  'ZRAČNA LUKA RIJEKA': 'Rijeka-aerodrom',
  'ZRAČNA LUKA PULA': 'Pula-aerodrom',
  'ZRAČNA LUKA DUBROVNIK': 'Dubrovnik-aerodrom',
  ČABAR: 'Parg-Čabar',
  VUKOVAR: 'Vukovar-Grabovo',
  'ZRAČNA LUKA MALI LOŠINJ': 'Mali Lošinj - Ćunski',
};

/** "RC Gradište (kod Županje)" -> "gradiste", "Split-Marjan-Marjan" -> "split-marjan" */
export function stationKey(name: string): string {
  const words = fold(name)
    .replace(/^rc\s+/, '')
    .replace(/\(.*?\)/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);
  return words.filter((w, i) => w !== words[i - 1]).join('-');
}

/** Station by key, built once per observations file */
const indexes = new WeakMap<Observations, Map<string, Station>>();

function index(obs: Observations): Map<string, Station> {
  let map = indexes.get(obs);
  if (!map) {
    map = new Map();
    for (const s of obs.stations) if (!map.has(stationKey(s.name))) map.set(stationKey(s.name), s);
    indexes.set(obs, map);
  }
  return map;
}

export function ownStation(obs: Observations | null, code: string): Own | undefined {
  if (!obs) return undefined;
  const s = index(obs).get(stationKey(ALIASES[code] ?? code));
  if (!s || (s.temp === null && s.symbol === null)) return undefined;
  return { station: s.name, t: obs.t, temp: s.temp, symbol: s.symbol };
}
