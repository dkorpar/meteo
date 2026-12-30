import { describe, expect, it } from 'vitest';
import type { Day, LocationFile, Step } from '../../../shared/types.ts';
import { zagrebDate, zagrebToUtc } from '../../../shared/zagreb-time.ts';
import {
  arrowSteps,
  dayAxis,
  monotonePath,
  niceMax,
  rainBars,
  rainTotal,
  stepHours,
  ticks,
  windClass,
  windSummary,
  windTo,
} from './charts.ts';
import { nowValues, OWN_MAX_AGE, withNow } from './forecast.ts';
import { stripItems } from './strip.ts';

const at = (d: number, h: number, m = 0) => zagrebToUtc(2026, 12, d, h, m);
const step = (t: number, temp = 5, wind = 'C0', mm = 0, symbol = '2'): Step => [t, temp, symbol, wind, mm, 0];
const ZAGREB = { lat: 45.8144, lon: 15.978 };

function file(own?: LocationFile['own']): LocationFile {
  return {
    v: 1,
    code: 'ZAGREB-MAKSIMIR',
    run: { hour: 12, issued: at(30, 4) },
    steps: [step(at(30, 5), 2), step(at(30, 6), 3)],
    days: [],
    now: null,
    warnings: [],
    ...(own ? { own } : {}),
  };
}

describe('now values', () => {
  const now = at(30, 5, 40);
  it('uses the own station when its reading is fresh', () => {
    expect(nowValues(file({ station: 'Zagreb-Maksimir', t: at(30, 5), temp: 7.2, symbol: '3n' }), now)).toEqual({
      temp: 7.2,
      symbol: '3n',
      measured: true,
    });
  });
  it('falls back to the forecast for an old reading or a missing value', () => {
    const old = file({ station: 'x', t: now - OWN_MAX_AGE - 1, temp: 7.2, symbol: '3n' });
    expect(nowValues(old, now)).toEqual({ temp: 2, symbol: '2', measured: false });
    const automatic = file({ station: 'x', t: at(30, 5), temp: -1, symbol: null });
    expect(nowValues(automatic, now)).toEqual({ temp: -1, symbol: '2', measured: true });
    expect(nowValues(file(), now)).toEqual({ temp: 2, symbol: '2', measured: false });
  });
  it('widens the day range to include the now temperature', () => {
    const day: Day = { date: '2026-12-30', lo: 1, hi: 5, pop: 0, mm: 0, symbol: '1' };
    expect(withNow(day, 6)).toMatchObject({ lo: 1, hi: 6 });
    expect(withNow(day, -2)).toMatchObject({ lo: -2, hi: 5 });
    expect(withNow(day, 3)).toBe(day);
    expect(withNow(day, undefined)).toBe(day);
  });
});

describe('strip', () => {
  const hourly = Array.from({ length: 6 }, (_, i) => step(at(30, 5 + i)));
  it('puts the sunrise between the hours and shows the hero values in "Now"', () => {
    const items = stripItems(hourly, at(30, 5, 30), at(30, 10), ZAGREB, { temp: 9, symbol: '1n', measured: true });
    expect(
      items.map(i => (i.kind === 'sun' ? 'sunrise' : zagrebDate(i.t) && new Date(i.t * 1000).getUTCHours())),
    ).toEqual([4, 5, 6, 'sunrise', 7, 8, 9]);
    expect(items[0]).toMatchObject({ kind: 'step', now: true, temp: 9, symbol: '1n' });
    expect(items[1]).toMatchObject({ now: false, temp: 5 });
  });
  it('leaves out a sunrise that has passed', () => {
    const items = stripItems(hourly.slice(3), at(30, 8, 10), at(30, 10), ZAGREB);
    expect(items.some(i => i.kind === 'sun')).toBe(false);
  });
  it('shows a sunset after the last 6-hourly step of the day', () => {
    const sixHourly = [1, 7, 13].map(h => step(zagrebToUtc(2027, 1, 5, h)));
    const end = zagrebToUtc(2027, 1, 6, 0) - 1;
    const kinds = stripItems(sixHourly, at(30, 12), end, ZAGREB).map(i =>
      i.kind === 'sun' ? (i.rise ? 'rise' : 'set') : 'step',
    );
    expect(kinds).toEqual(['step', 'step', 'rise', 'step', 'set']);
  });
  it('has no sun columns without coordinates', () => {
    expect(stripItems(hourly, at(30, 5), at(30, 10)).every(i => i.kind === 'step')).toBe(true);
  });
});

describe('charts', () => {
  it('spans the local day, 23 hours on the spring DST day', () => {
    const axis = dayAxis('2026-03-29');
    expect((axis.to - axis.from) / 3600).toBe(23);
    const t = ticks(axis);
    expect(t).toHaveLength(4);
    expect((t[1] ?? 0) - axis.from).toBe(5 * 3600);
    expect(ticks(dayAxis('2026-12-30'))).toEqual([0, 6, 12, 18].map(h => at(30, h)));
  });
  // Hourly until 20:00, then 3-hourly, like day 3 of the 7d feed
  const mixed = [...[18, 19, 20].map(h => step(at(30, h), 5, 'SW1', 0.2)), step(at(30, 23), 5, 'N2', 4.4)];
  const next = [step(at(31, 2), 5, 'N1', 7.7)];
  const all = [...mixed, ...next];
  it('measures each step from the one before', () => {
    expect(all.map(s => stepHours(s, all))).toEqual([1, 1, 1, 3, 3]);
  });
  it('draws rain as mm per hour over the hours of the step, clipped to the day', () => {
    const [, , , late] = rainBars(mixed, all, dayAxis('2026-12-30'));
    expect(late).toMatchObject({ from: at(30, 20), to: at(30, 23), mm: 4.4 });
    expect(late?.rate).toBeCloseTo(1.467, 3);
    const [first] = rainBars(next, all, dayAxis('2026-12-31'));
    expect(first?.from).toBe(at(31, 0));
    expect(rainTotal(mixed)).toBe(5);
  });
  it.each([
    [0.2, 0.5],
    [1.47, 2],
    [7.7, 10],
    [60, 100],
    [130, 150],
  ])('rounds a rain peak of %s mm/h up to %s', (max, top) => expect(niceMax(max)).toBe(top));
  it('reads wind class and direction', () => {
    expect(['C0', 'N1', 'NW2', 'SE4'].map(windClass)).toEqual([0, 1, 2, 4]);
    // The feed gives where the wind comes from; arrows point where it blows to
    expect(['N1', 'NW2', 'SE3', 'C0'].map(windTo)).toEqual([180, 135, 315, null]);
    expect(windSummary(mixed)).toBe('Up to Moderate · 5.5–10.7 m/s');
    expect(windSummary([step(at(30, 1))])).toBe('Calm all day');
  });
  it('puts wind arrows every 3 hours on hourly steps and on every longer step', () => {
    const hourly = Array.from({ length: 7 }, (_, h) => step(at(30, h)));
    expect(arrowSteps(hourly, hourly).map(s => s[0])).toEqual([at(30, 0), at(30, 3), at(30, 6)]);
    expect(arrowSteps(mixed, all).map(s => s[0])).toEqual([at(30, 18), at(30, 23)]);
  });
  it('draws a smooth line that never goes past the points', () => {
    const d = monotonePath([
      [0, 10],
      [10, 0],
      [20, 10],
      [30, 8],
    ]);
    const ys = [...d.matchAll(/[\d.]+,([\d.]+)/g)].map(m => Number(m[1]));
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(10);
    expect(monotonePath([[5, 5]])).toBe('M5,5');
    expect(monotonePath([])).toBe('');
  });
});
