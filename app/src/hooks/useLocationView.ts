import { displayName } from '../../../shared/names.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { locationForecast } from '../lib/views.ts';
import { clock } from '../state/clock.ts';
import { HERE } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { openLayer } from '../state/ui.ts';
import { failedFor, fileFor, loadLocation, weather } from '../state/weather.ts';
import { useLocation } from './useLocations.ts';
import { useReducedMotion } from './useReducedMotion.ts';
import { useTopBar } from './useTopBar.ts';

/** One location page of the main screen */
export function useLocationView(page: string, code: string) {
  const { unit, clock: clockFormat } = useStore(settings);
  const now = useStore(clock);
  const file = useStore(weather, w => fileFor(w, code));
  const failed = useStore(weather, w => failedFor(w, code));
  const place = useLocation(code);
  const reduceMotion = useReducedMotion();
  const forecast = file ? locationForecast(file, now, place) : null;
  const status: 'ready' | 'failed' | 'loading' = file ? 'ready' : failed ? 'failed' : 'loading';

  return {
    topBar: { icon: page === HERE ? ('here' as const) : ('pin' as const), name: displayName(code), ...useTopBar() },
    status,
    onRetry: () => loadLocation(code),
    forecast:
      file && forecast
        ? {
            ...forecast,
            observed: file.now,
            county: place?.county,
            now,
            today: zagrebDate(now),
            unit,
            clock: clockFormat,
            reduceMotion,
            onOpenWarning: () =>
              openLayer('croatia', { croatiaDay: 0, croatiaCounty: forecast.warnings[0]?.area ?? null }),
            onOpenAir: () => openLayer('air', { airStation: 0 }),
            onOpenDay: (day: number) => openLayer('day', { day }),
          }
        : null,
  };
}
