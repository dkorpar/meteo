// What each screen shows of a location file at a given time. Pure; the hooks add settings and callbacks.
import type { AirStation, Day, LocationFile, Warning } from '../../../shared/types.ts';
import { primaryAir } from './air.ts';
import {
  currentIndex,
  isStale,
  type NowValues,
  nextHours,
  nowValues,
  todayWarnings,
  visibleDays,
  withNow,
} from './forecast.ts';
import { hasRainLine, type StripItem, stripItems } from './strip.ts';

type Place = { lat: number; lon: number } | undefined;

export interface LocationForecast {
  current: NowValues;
  /** Up to 7 days from today; today's range includes the hero temperature */
  days: Day[];
  hours: StripItem[];
  rainLine: boolean;
  warnings: Warning[];
  air: AirStation | null;
  /** Issue time when the forecast is old, else null */
  stale: number | null;
}

/** Main screen of a location; null when the file has no steps. */
export function locationForecast(file: LocationFile, now: number, place: Place): LocationForecast | null {
  const current = nowValues(file, now);
  if (!current) return null;
  const visible = visibleDays(file.days, now);
  // Today's range includes the measured temperature, so the hero never reads "6°" over "H 5°"
  const days = visible[0] ? [withNow(visible[0], current.temp), ...visible.slice(1)] : visible;
  const steps = nextHours(file.steps, now);
  const hours = stripItems(steps, now, steps.at(-1)?.[0] ?? now, place, current);
  return {
    current,
    days,
    hours,
    rainLine: hasRainLine(hours),
    warnings: todayWarnings(file.warnings, now),
    air: primaryAir(file, now),
    stale: isStale(file, now) ? file.run.issued : null,
  };
}

export interface PlaceSummary {
  /** Current step's symbol and temperature */
  symbol: string;
  temp: number;
  today: Day | undefined;
  warning: boolean;
}

/** Card in the Locations panel; null without steps. */
export function placeSummary(file: LocationFile, now: number): PlaceSummary | null {
  const step = file.steps[currentIndex(file.steps, now)];
  if (!step) return null;
  return {
    symbol: step[2],
    temp: step[1],
    today: visibleDays(file.days, now)[0],
    warning: todayWarnings(file.warnings, now).length > 0,
  };
}
