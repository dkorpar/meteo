import { type ComponentType, lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { LocationsPanel } from './components/LocationsPanel.tsx';
import { MainScreen } from './components/MainScreen.tsx';
import { cx } from './lib/cx.ts';
import { loadLocations, nearest } from './lib/locations.ts';
import { platform } from './lib/platform.ts';
import { startClock, tick } from './state/clock.ts';
import { clearHere, codeOf, pagesOf, places, setHere } from './state/places.ts';
import { useStore } from './state/store.ts';
import { isOpen, ui } from './state/ui.ts';
import { refreshAll } from './state/weather.ts';

// A failed chunk after a deploy means the old version is gone: reload once into the new one
const lazyChunk = (load: () => Promise<{ default: ComponentType }>) =>
  lazy<ComponentType>(() =>
    load().catch(() => {
      if (!sessionStorage.getItem('meteo.reloaded')) {
        sessionStorage.setItem('meteo.reloaded', '1');
        location.reload();
      }
      return { default: () => null };
    }),
  );

const CroatiaPage = lazyChunk(() => import('./components/CroatiaPage.tsx'));
// Rendered right away, so the sheets load just after the first paint and are ready before a tap
const Sheets = lazyChunk(() => import('./components/Sheets.tsx'));

const REFRESH_MS = 10 * 60_000;

const shownCodes = () => {
  const p = places.get();
  return pagesOf(p).map(k => codeOf(p, k));
};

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

export function App() {
  const u = useStore(ui);
  const p = useStore(places);
  const [croatiaMounted, setCroatiaMounted] = useState(false);
  const croatiaOpen = isOpen(u, 'croatia');
  if (croatiaOpen && !croatiaMounted) setCroatiaMounted(true);

  const refresh = useCallback(() => refreshAll(shownCodes()), []);

  // Launch, back to foreground, every 10 minutes while visible
  useEffect(() => {
    locate();
    refresh();
    const stopClock = startClock();
    let timer = setInterval(refresh, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      tick();
      refresh();
      clearInterval(timer);
      timer = setInterval(refresh, REFRESH_MS);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopClock();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // A newly added or located place needs its file
  const key = pagesOf(p)
    .map(k => codeOf(p, k))
    .join('|');
  useEffect(() => {
    if (key) refreshAll(key.split('|'));
  }, [key]);

  return (
    // k-ios / k-material turn on Konsta's platform styles; safe-areas sets the --k-safe-area-* insets
    <div className={cx('safe-areas fixed inset-0 overflow-hidden', platform === 'ios' ? 'k-ios' : 'k-material')}>
      <MainScreen onRefresh={refresh} />
      <LocationsPanel />
      {croatiaMounted && (
        <Suspense fallback={null}>
          <CroatiaPage />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <Sheets />
      </Suspense>
    </div>
  );
}
