// Location files and warnings: localStorage for the first paint, then revalidation (design §5.2).
import { slugify } from '../../../shared/slug.ts';
import type { LocationFile, Warning, WarningsFile } from '../../../shared/types.ts';
import { createStore, readJson, writeJson } from './store.ts';

export interface Weather {
  files: Record<string, LocationFile>;
  /** slug -> true when the last request failed */
  failed: Record<string, boolean>;
  warnings: Warning[] | null;
}

const fileKey = (slug: string) => `meteo.data.${slug}`;
const WARNINGS_KEY = 'meteo.warnings';
const base = import.meta.env.BASE_URL;

export const weather = createStore<Weather>({
  files: {},
  failed: {},
  warnings: readJson<Warning[] | null>(WARNINGS_KEY, null),
});

/** Read cached files synchronously so the first render already has data. */
export function hydrate(codes: string[]): void {
  const files: Record<string, LocationFile> = {};
  for (const code of codes) {
    const slug = slugify(code);
    const file = readJson<LocationFile | null>(fileKey(slug), null);
    if (file?.v === 1) files[slug] = file;
  }
  weather.set(w => ({ ...w, files: { ...files, ...w.files } }));
}

const inFlight = new Map<string, Promise<void>>();

async function getJson<T>(path: string): Promise<T> {
  // no-cache: revalidate with the server, so unchanged files cost a 304
  const res = await fetch(`${base}${path}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return (await res.json()) as T;
}

function once(key: string, run: () => Promise<void>): Promise<void> {
  const pending = inFlight.get(key);
  if (pending) return pending;
  const p = run().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

export function loadLocation(code: string): Promise<void> {
  const slug = slugify(code);
  return once(slug, async () => {
    try {
      const file = await getJson<LocationFile>(`data/loc/${slug}.json`);
      if (file.v !== 1) throw new Error(`Unknown format v${file.v}`);
      writeJson(fileKey(slug), file);
      weather.set(w => ({ ...w, files: { ...w.files, [slug]: file }, failed: { ...w.failed, [slug]: false } }));
    } catch {
      weather.set(w => ({ ...w, failed: { ...w.failed, [slug]: true } }));
    }
  });
}

export function loadWarnings(): Promise<void> {
  return once('#warnings', async () => {
    try {
      const file = await getJson<WarningsFile>('data/warnings.json');
      writeJson(WARNINGS_KEY, file.warnings);
      weather.set(w => ({ ...w, warnings: file.warnings }));
    } catch {
      // Keep the cached list
    }
  });
}

export async function refreshAll(codes: string[]): Promise<void> {
  await Promise.all([...new Set(codes)].map(loadLocation).concat(loadWarnings()));
}

/** Drop cached files of locations that are no longer shown. */
export function forget(keep: string[]): void {
  const slugs = new Set(keep.map(slugify));
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('meteo.data.') && !slugs.has(key.slice('meteo.data.'.length))) localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

export function fileFor(w: Weather, code: string): LocationFile | undefined {
  return w.files[slugify(code)];
}

export function failedFor(w: Weather, code: string): boolean {
  return w.failed[slugify(code)] === true;
}
