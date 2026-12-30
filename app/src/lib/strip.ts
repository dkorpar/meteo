// Columns of the step strip (hourly card, day drawer) with sunrise and sunset in between.
import { sunTimes } from '../../../shared/sun.ts';
import type { Step } from '../../../shared/types.ts';
import { addDays, zagrebDate } from '../../../shared/zagreb-time.ts';
import type { NowValues } from './forecast.ts';

export type StripItem =
  | { kind: 'step'; t: number; temp: number; symbol: string; pop: number; now: boolean }
  | { kind: 'sun'; t: number; rise: boolean };

/** Sunrises and sunsets in [from, to], in time order */
export function sunEvents(from: number, to: number, lat: number, lon: number): { t: number; rise: boolean }[] {
  const out: { t: number; rise: boolean }[] = [];
  const last = zagrebDate(to);
  for (let date = zagrebDate(from); date <= last; date = addDays(date, 1)) {
    const { rise, set } = sunTimes(date, lat, lon);
    if (rise !== null) out.push({ t: rise, rise: true });
    if (set !== null) out.push({ t: set, rise: false });
  }
  return out.filter(e => e.t >= from && e.t <= to);
}

/**
 * Steps plus the sun events between max(first step, now) and `until`. A first step that has
 * started is "Now" and shows `current` (the hero values).
 */
export function stripItems(
  steps: Step[],
  now: number,
  until: number,
  place?: { lat: number; lon: number },
  current?: NowValues | null,
): StripItem[] {
  const items: StripItem[] = steps.map((s, i) => {
    const isNow = i === 0 && s[0] <= now;
    return {
      kind: 'step',
      t: s[0],
      temp: isNow && current ? current.temp : s[1],
      symbol: isNow && current ? current.symbol : s[2],
      pop: s[5],
      now: isNow,
    };
  });
  const first = steps[0];
  if (!place || !first) return items;
  const sun = sunEvents(Math.max(first[0], now), until, place.lat, place.lon);
  // Stable merge: a sun event goes after the steps at or before its time
  return [...items, ...sun.map(e => ({ kind: 'sun' as const, ...e }))].sort(
    (a, b) => a.t - b.t || (a.kind === b.kind ? 0 : a.kind === 'step' ? -1 : 1),
  );
}

/** The rain line is reserved only when some step has one, so the card stays evenly padded */
export const hasRainLine = (items: StripItem[]) => items.some(i => i.kind === 'step' && i.pop >= 10);
