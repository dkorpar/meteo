// What the day drawer shows of a location file. Pure; useDayDrawer adds settings and callbacks.
import type { Day, LocationFile, Step, Warning } from '../../../shared/types.ts';
import { addDays, dayStart, zagrebDate } from '../../../shared/zagreb-time.ts';
import { daySteps, nowValues, visibleDays, warningsOn, withNow } from './forecast.ts';
import { hasRainLine, type StripItem, stripItems } from './strip.ts';

type Place = { lat: number; lon: number } | undefined;

export interface DayForecast {
  day: Day;
  steps: Step[];
  warnings: Warning[];
  items: StripItem[];
  rainLine: boolean;
}

/** Day drawer for visible day `index`; null when there is no such day. */
export function dayForecast(file: LocationFile, index: number, now: number, place: Place): DayForecast | null {
  const visible = visibleDays(file.days, now)[index];
  if (!visible) return null;
  const isToday = visible.date === zagrebDate(now);
  // Today starts with the hero values, like the hourly card
  const current = isToday ? nowValues(file, now) : null;
  const day = isToday ? withNow(visible, current?.temp) : visible;
  const steps = daySteps(file.steps, day.date, now);
  const items = stripItems(steps, now, dayStart(addDays(day.date, 1)) - 1, place, current);
  return {
    day,
    steps,
    // CAP covers today, tomorrow and the day after; later days have none
    warnings: warningsOn(file.warnings, day.date, now),
    items,
    rainLine: hasRainLine(items),
  };
}
