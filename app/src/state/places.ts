// Saved locations, the selected page and "My location" (Requirements 8.4, 9, 11).
import { createStore, readJson, writeJson } from './store.ts';

export const HERE = '@here';
/** The Croatia page (radar and warnings), first in the swipe order */
export const CROATIA = '@croatia';
export const DEFAULT_CODE = 'ZAGREB-GRIČ';

export interface Here {
  code: string;
  lat?: number;
  lon?: number;
}

export interface Places {
  saved: string[];
  /** A saved code, HERE or CROATIA; null until the user picks one */
  selected: string | null;
  here: Here | null;
}

const K = { saved: 'meteo.saved', selected: 'meteo.selected', here: 'meteo.hereCode' };

const rememberedHere = readJson<string | null>(K.here, null);
export const places = createStore<Places>({
  saved: readJson<string[]>(K.saved, [DEFAULT_CODE]),
  selected: readJson<string | null>(K.selected, null),
  // Shown right away; confirmed or cleared once geolocation answers
  here: rememberedHere ? { code: rememberedHere } : null,
});

function persist(p: Places): void {
  writeJson(K.saved, p.saved);
  // The app never starts on the Croatia page, so the last location stays the stored one
  if (p.selected !== CROATIA) writeJson(K.selected, p.selected);
  writeJson(K.here, p.here?.code ?? null);
}

function update(fn: (p: Places) => Places): void {
  places.set(fn);
  persist(places.get());
}

/** Pages the user swipes through: My location first, then the saved locations. */
export function pagesOf(p: Places): string[] {
  return p.here ? [HERE, ...p.saved] : p.saved;
}

/** Pages of the main screen: Croatia, then the location pages. */
export function swipePagesOf(p: Places): string[] {
  return [CROATIA, ...pagesOf(p)];
}
export function selectedPage(p: Places): string {
  const pages = pagesOf(p);
  if (p.selected === CROATIA) return CROATIA;
  return p.selected && pages.includes(p.selected) ? p.selected : (pages[0] ?? DEFAULT_CODE);
}

export function codeOf(p: Places, page: string): string {
  return page === HERE ? (p.here?.code ?? DEFAULT_CODE) : page;
}

export function select(page: string): void {
  update(p => ({ ...p, selected: page }));
}

export function addLocation(code: string): void {
  update(p => ({ ...p, saved: p.saved.includes(code) ? p.saved : [...p.saved, code], selected: code }));
}

export function removeLocation(code: string): void {
  update(p => {
    const saved = p.saved.filter(c => c !== code);
    return { ...p, saved: saved.length || p.here ? saved : [DEFAULT_CODE] };
  });
}

export function setHere(code: string, lat: number, lon: number): void {
  update(p => {
    // Take over the start page unless the user already picked something other than the default
    const takeOver = !p.here && (!p.selected || p.selected === DEFAULT_CODE);
    return { ...p, here: { code, lat, lon }, selected: takeOver ? HERE : p.selected };
  });
}

export function clearHere(): void {
  update(p => {
    const saved = p.saved.length ? p.saved : [DEFAULT_CODE];
    return { ...p, here: null, saved, selected: p.selected === HERE ? (saved[0] ?? DEFAULT_CODE) : p.selected };
  });
}
