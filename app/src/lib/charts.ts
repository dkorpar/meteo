// Geometry of the day drawer charts (spec day-detail, design §5.2). All functions are pure.
import type { Step } from '../../../shared/types.ts';
import { addDays, dayStart, zagrebParts } from '../../../shared/zagreb-time.ts';

const HOUR = 3600;

/** One local day, 00:00 to 24:00 (23 or 25 hours on DST days) */
export interface Axis {
  from: number;
  to: number;
}

export const dayAxis = (date: string): Axis => ({ from: dayStart(date), to: dayStart(addDays(date, 1)) });

/** x position of `t` on a plot `width` wide */
export const xOf = (axis: Axis, width: number) => (t: number) => ((t - axis.from) / (axis.to - axis.from)) * width;

/** Local 00, 06, 12 and 18 */
export function ticks(axis: Axis): number[] {
  const out: number[] = [];
  // Step by hour and keep the local hours, so DST days keep their labels
  for (let t = axis.from; t < axis.to; t += HOUR) if (zagrebParts(t).hour % 6 === 0) out.push(t);
  return out;
}

/** Hours since the previous step in the whole forecast; the first step uses the next gap. */
export function stepHours(step: Step, all: Step[]): number {
  const i = all.indexOf(step);
  const prev = all[i - 1];
  const next = all[i + 1];
  if (prev) return Math.round((step[0] - prev[0]) / HOUR);
  if (next) return Math.round((next[0] - step[0]) / HOUR);
  return 1;
}

// Wind: direction + strength class (meteo-data.md §6.2)

export const WIND_CLASSES = [
  { name: 'Calm', ms: '< 1.6 m/s' },
  { name: 'Light', ms: '1.6–5.4 m/s' },
  { name: 'Moderate', ms: '5.5–10.7 m/s' },
  { name: 'Strong', ms: '10.8–17.1 m/s' },
  { name: 'Gale', ms: '≥ 17.2 m/s' },
] as const;

/** "NW2" -> 2, "C0" -> 0 */
export function windClass(code: string): number {
  const n = Number.parseInt(code.replace(/^[A-Z]+/, ''), 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(4, n)) : 0;
}

const BEARINGS: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

/** Direction the wind blows TO in degrees (the feed gives where it comes from); null when calm */
export function windTo(code: string): number | null {
  const from = BEARINGS[code.replace(/\d+$/, '')];
  return from === undefined || windClass(code) === 0 ? null : (from + 180) % 360;
}

/** "Up to Moderate · 5.5–10.7 m/s" or "Calm all day" */
export function windSummary(steps: Step[]): string {
  const max = Math.max(0, ...steps.map(s => windClass(s[3])));
  const c = WIND_CLASSES[max] ?? WIND_CLASSES[0];
  return max === 0 ? 'Calm all day' : `Up to ${c.name} · ${c.ms}`;
}

/** Arrows on every 3-hourly or longer step; on hourly steps only at 00, 03, 06 … local */
export function arrowSteps(steps: Step[], all: Step[]): Step[] {
  return steps.filter(s => {
    return stepHours(s, all) >= 3 || zagrebParts(s[0]).hour % 3 === 0;
  });
}

// Rain

export interface RainBar {
  from: number;
  to: number;
  mm: number;
  /** mm per hour */
  rate: number;
}

/** One bar per step over the hours since the previous step, clipped to the day */
export function rainBars(steps: Step[], all: Step[], axis: Axis): RainBar[] {
  return steps.map(s => {
    const hours = stepHours(s, all);
    return {
      from: Math.max(axis.from, s[0] - hours * HOUR),
      to: Math.min(axis.to, s[0]),
      mm: s[4],
      rate: s[4] / hours,
    };
  });
}

/** Rounded mm total of the steps */
export const rainTotal = (steps: Step[]) => Math.round(steps.reduce((sum, s) => sum + s[4], 0) * 10) / 10;

const NICE = [0.5, 1, 2, 5, 10, 20, 50, 100];

/** Top of the rain scale: the smallest nice value at or above `max`, at least 0.5 mm/h */
export const niceMax = (max: number) => NICE.find(n => n >= max) ?? Math.ceil(max / 50) * 50;

// Temperature

/** Smooth path through the points without overshooting them (monotone cubic, Fritsch–Carlson) */
export function monotonePath(points: [number, number][]): string {
  const [first, ...rest] = points;
  if (!first) return '';
  let d = `M${f(first[0])},${f(first[1])}`;
  if (!rest.length) return d;
  const segs = rest.map((p, i) => {
    const prev = points[i] as [number, number];
    const dx = p[0] - prev[0];
    return { dx, slope: (p[1] - prev[1]) / (dx || 1) };
  });
  // Tangent per point: 0 at a local extreme, else a weighted harmonic mean of the neighbouring slopes
  const tangents = points.map((_, i) => {
    const a = segs[i - 1];
    const b = segs[i];
    if (!a || !b) return (a ?? b)?.slope ?? 0;
    if (a.slope * b.slope <= 0) return 0;
    return (3 * (a.dx + b.dx)) / ((2 * b.dx + a.dx) / a.slope + (b.dx + 2 * a.dx) / b.slope);
  });
  segs.forEach((seg, i) => {
    const [x0, y0] = points[i] as [number, number];
    const [x1, y1] = points[i + 1] as [number, number];
    const h = seg.dx / 3;
    const c1 = y0 + (tangents[i] ?? 0) * h;
    const c2 = y1 - (tangents[i + 1] ?? 0) * h;
    d += `C${f(x0 + h)},${f(c1)},${f(x1 - h)},${f(c2)},${f(x1)},${f(y1)}`;
  });
  return d;
}

const f = (v: number) => (Math.round(v * 10) / 10).toString();
