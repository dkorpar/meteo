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

const DIRECTION = /^[A-Z]+/;
const STRENGTH = /\d+$/;

/** "NW2" -> 2, "C0" -> 0 */
export function windClass(code: string): number {
  const n = Number.parseInt(code.replace(DIRECTION, ''), 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(4, n)) : 0;
}

const BEARINGS: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

/** Direction the wind blows TO in degrees (the feed gives where it comes from); null when calm */
export function windTo(code: string): number | null {
  const from = BEARINGS[code.replace(STRENGTH, '')];
  return from === undefined || windClass(code) === 0 ? null : (from + 180) % 360;
}

/** "Up to Moderate · 5.5–10.7 m/s" or "Calm all day" */
export function windSummary(steps: Step[]): string {
  let max = 0;
  for (const s of steps) max = Math.max(max, windClass(s[3]));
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

// Chart view model: everything the day drawer draws, in px rounded to 0.1

/** Sizes in px; the right gutter holds the value labels and is the same in every chart, so the times line up */
export const CHART = { gutter: 46, axisH: 16, arrowRow: 16, tempH: 96, windH: 60, rainH: 60 } as const;
const TEMP_PAD = 18;

const r1 = (v: number) => Math.round(v * 10) / 10;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export interface TempMark {
  x: number;
  y: number;
  /** Label position, kept inside the plot */
  labelX: number;
  labelY: number;
  /** °C */
  temp: number;
}

export interface WindArrow {
  t: number;
  x: number;
  /** Degrees the wind blows to; null when calm */
  to: number | null;
}

export interface Rect {
  key: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DayChartsModel {
  /** Plot width (without the gutter) */
  pw: number;
  ticks: { t: number; x: number }[];
  temp: { line: string; area: string; marks: TempMark[]; lo: number; hi: number };
  wind: { summary: string; arrows: WindArrow[]; bars: Rect[] };
  rain: { total: number; top: number; bars: Rect[] };
}

function tempChart(steps: Step[], x: (t: number) => number, pw: number): DayChartsModel['temp'] {
  const { tempH } = CHART;
  let iLo = 0;
  let iHi = 0;
  steps.forEach((s, i) => {
    if (s[1] < (steps[iLo] as Step)[1]) iLo = i;
    if (s[1] > (steps[iHi] as Step)[1]) iHi = i;
  });
  const lo = steps[iLo]?.[1] ?? 0;
  const hi = steps[iHi]?.[1] ?? 0;
  const y = (v: number) => (hi === lo ? tempH / 2 : TEMP_PAD + (1 - (v - lo) / (hi - lo)) * (tempH - 2 * TEMP_PAD));
  const points = steps.map((s): [number, number] => [x(s[0]), y(s[1])]);
  const line = monotonePath(points);
  const first = points[0] ?? [0, 0];
  const last = points.at(-1) ?? first;
  const marks = (iLo === iHi ? [iHi] : [iHi, iLo]).map(i => {
    const [px, py] = points[i] ?? first;
    return {
      x: r1(px),
      y: r1(py),
      labelX: r1(clamp(px, 10, pw - 10)),
      labelY: r1(i === iHi ? py - 8 : py + 16),
      temp: steps[i]?.[1] ?? 0,
    };
  });
  return { line, area: `${line}L${r1(last[0])},${tempH}L${r1(first[0])},${tempH}Z`, marks, lo, hi };
}

function windChart(steps: Step[], all: Step[], x: (t: number) => number, pw: number): DayChartsModel['wind'] {
  const { windH } = CHART;
  const pxPerS = (x(HOUR) - x(0)) / HOUR;
  return {
    summary: windSummary(steps),
    arrows: arrowSteps(steps, all).map(s => ({ t: s[0], x: r1(clamp(x(s[0]), 6, pw - 6)), to: windTo(s[3]) })),
    bars: steps.map(s => {
      const c = windClass(s[3]);
      const w = Math.min(14, Math.max(3, stepHours(s, all) * HOUR * pxPerS * 0.6));
      const h = c ? (c / 4) * windH : 2;
      return { key: s[0], x: r1(clamp(x(s[0]) - w / 2, 0, pw - w)), y: r1(windH - h), w: r1(w), h: r1(h) };
    }),
  };
}

function rainChart(steps: Step[], all: Step[], axis: Axis, x: (t: number) => number): DayChartsModel['rain'] {
  const { rainH } = CHART;
  const total = rainTotal(steps);
  const list = total === 0 ? [] : rainBars(steps, all, axis);
  let max = 0;
  for (const b of list) max = Math.max(max, b.rate);
  const top = niceMax(max);
  const bars: Rect[] = [];
  for (const b of list) {
    if (b.mm <= 0) continue;
    const h = Math.max(1.5, (b.rate / top) * rainH);
    const bx = x(b.from) + 0.5;
    bars.push({ key: b.to, x: r1(bx), y: r1(rainH - h), w: r1(Math.max(1.5, x(b.to) - bx - 0.5)), h: r1(h) });
  }
  return { total, top, bars };
}

/** Temperature, wind and rain of one day on a shared 00–24 axis, for a card `width` px wide; null without steps */
export function dayCharts(date: string, steps: Step[], all: Step[], width: number): DayChartsModel | null {
  if (!steps.length) return null;
  const axis = dayAxis(date);
  const pw = Math.max(120, width - CHART.gutter);
  const x = xOf(axis, pw);
  return {
    pw,
    ticks: ticks(axis).map(t => ({ t, x: r1(x(t)) })),
    temp: tempChart(steps, x, pw),
    wind: windChart(steps, all, x, pw),
    rain: rainChart(steps, all, axis, x),
  };
}
