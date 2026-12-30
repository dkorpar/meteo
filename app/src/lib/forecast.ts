// Render-time views of a location file (design §5.2). All functions are pure.
import type { Day, LocationFile, Step, Warning } from '../../../shared/types.ts';
import { addDays, dayStart, zagrebDate } from '../../../shared/zagreb-time.ts';

const HOUR = 3600;

/** Older own-station readings fall back to the forecast */
export const OWN_MAX_AGE = 2 * HOUR;

export interface NowValues {
  temp: number;
  symbol: string;
  /** True when any value comes from the own station */
  measured: boolean;
}

/** Hero values: the own station's reading where it has one, else the current forecast step. */
export function nowValues(file: LocationFile, now: number): NowValues | null {
  const step = file.steps[currentIndex(file.steps, now)];
  if (!step) return null;
  const own = file.own && now - file.own.t <= OWN_MAX_AGE ? file.own : null;
  return {
    temp: own?.temp ?? step[1],
    symbol: own?.symbol ?? step[2],
    measured: own?.temp != null || own?.symbol != null,
  };
}

/** A day's range widened to include the now temperature (today only). */
export function withNow(day: Day, temp: number | undefined): Day {
  if (temp === undefined || (temp >= day.lo && temp <= day.hi)) return day;
  return { ...day, lo: Math.min(day.lo, temp), hi: Math.max(day.hi, temp) };
}

/** Last step that has started; the first step when all are in the future. */
export function currentIndex(steps: Step[], now: number): number {
  let index = 0;
  for (let i = 0; i < steps.length; i++) {
    if ((steps[i] as Step)[0] <= now) index = i;
    else break;
  }
  return index;
}

/** The current step and the next 24 hours. */
export function nextHours(steps: Step[], now: number): Step[] {
  const i = currentIndex(steps, now);
  const start = steps[i]?.[0] ?? now;
  return steps.slice(i).filter(s => s[0] <= start + 24 * HOUR);
}

/** Days from today on, at most 7. */
export function visibleDays(days: Day[], now: number): Day[] {
  const today = zagrebDate(now);
  return days.filter(d => d.date >= today).slice(0, 7);
}

/** Steps of one local day; for today only from the current step. */
export function daySteps(steps: Step[], date: string, now: number): Step[] {
  const fromT = date === zagrebDate(now) ? (steps[currentIndex(steps, now)]?.[0] ?? 0) : 0;
  return steps.filter(s => s[0] >= fromT && zagrebDate(s[0]) === date);
}

/** Step spacings in hours, in order (e.g. [1, 3] on the day the feed turns 3-hourly). */
export function stepIntervals(daySteps: Step[], all: Step[]): number[] {
  // A day with a single step: use the gap to its neighbour
  const i = all.indexOf(daySteps[0] as Step);
  const list = daySteps.length > 1 ? daySteps : all.slice(Math.max(0, i - 1), i + 1);
  const out: number[] = [];
  for (let k = 1; k < list.length; k++) {
    const h = Math.round(((list[k] as Step)[0] - (list[k - 1] as Step)[0]) / HOUR);
    if (out.at(-1) !== h) out.push(h);
  }
  return out.length ? out : [1];
}

const every = (h: number) => (h === 1 ? 'hourly' : `every ${h} hours`);

/** "Hourly", "Every 3 hours", "Hourly, then every 3 hours" */
export function intervalLabel(hours: number[]): string {
  const text = hours.map(every).join(', then ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const bySeverity = (a: Warning, b: Warning) => b.level - a.level || a.onset - b.onset;

/** Warnings that overlap the rest of `date` (Zagreb) and have not expired. */
export function warningsOn(warnings: Warning[], date: string, now: number): Warning[] {
  const from = Math.max(dayStart(date), now);
  const to = dayStart(addDays(date, 1));
  return warnings.filter(w => w.expires > from && w.onset < to).sort(bySeverity);
}

export const todayWarnings = (warnings: Warning[], now: number) => warningsOn(warnings, zagrebDate(now), now);

/** Highest level per area for a day, for the map. */
export function levelsByArea(warnings: Warning[], date: string, now: number): Record<string, number> {
  const levels: Record<string, number> = {};
  for (const w of warningsOn(warnings, date, now)) levels[w.area] = Math.max(levels[w.area] ?? 1, w.level);
  return levels;
}

/** The forecast is old when DHMZ hasn't issued a new run for 6 hours. */
export const isStale = (file: LocationFile, now: number) => now - file.run.issued > 6 * HOUR;

/** Warnings of a day for the Croatia page list, most severe first; only `area` when set. */
export function areaWarnings(warnings: Warning[], date: string, now: number, area: string | null): Warning[] {
  const list = warningsOn(warnings, date, now);
  return area ? list.filter(w => w.area === area) : list;
}

/** Symbol of the current step (theme of the drawers and cards) */
export const currentSymbol = (file: LocationFile, now: number): string | undefined =>
  file.steps[currentIndex(file.steps, now)]?.[2];
