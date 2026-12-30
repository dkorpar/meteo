// App lifecycle, started once from main.tsx: geolocation, the clock and keeping the shown files fresh.
import { nearest } from '../lib/locations.ts';
import { startClock, tick } from './clock.ts';
import { loadLocations } from './locations.ts';
import { clearHere, codeOf, pagesOf, places, setHere } from './places.ts';
import { forget, loadLocation, refreshAll } from './weather.ts';

const REFRESH_MS = 10 * 60_000;

const shownCodes = () => {
  const p = places.get();
  return pagesOf(p).map(k => codeOf(p, k));
};

/** Revalidates the files of every shown location and the warnings. */
export const refreshShown = (): Promise<void> => refreshAll(shownCodes());

function locate(): void {
  // Dev only: ?geo=43.508,16.440 simulates a position
  const fake = import.meta.env.DEV ? new URLSearchParams(location.search).get('geo') : null;
  const apply = async (lat: number, lon: number) => {
    const hit = nearest(await loadLocations(), lat, lon);
    if (hit) setHere(hit.code, lat, lon);
  };
  if (fake) {
    const [lat, lon] = fake.split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lon)) apply(lat as number, lon as number);
    return;
  }
  if (!isSecureContext || !('geolocation' in navigator)) {
    clearHere();
    return;
  }
  navigator.geolocation.getCurrentPosition(
    pos => apply(pos.coords.latitude, pos.coords.longitude),
    err => {
      // Keep the remembered location on a timeout; forget it when permission is gone
      if (err.code === err.PERMISSION_DENIED) clearHere();
    },
    { maximumAge: 15 * 60_000, timeout: 10_000 },
  );
}

let started = false;

/** Launch, back to foreground, every 10 minutes while visible; new places load their file right away. */
export function startApp(): void {
  if (started) return;
  started = true;
  locate();
  refreshShown();
  startClock();
  let timer = setInterval(refreshShown, REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    tick();
    refreshShown();
    clearInterval(timer);
    timer = setInterval(refreshShown, REFRESH_MS);
  });

  let shown = new Set(shownCodes());
  places.subscribe(() => {
    const codes = shownCodes();
    const next = new Set(codes);
    for (const code of next) if (!shown.has(code)) loadLocation(code);
    // Drop the cached files of places that are gone
    if ([...shown].some(code => !next.has(code))) forget(codes);
    shown = next;
  });
}
