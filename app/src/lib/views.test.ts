import { describe, expect, it } from 'vitest';
import type { AirStation, LocationFile, Step } from '../../../shared/types.ts';
import { zagrebToUtc } from '../../../shared/zagreb-time.ts';
import { kindNotes } from './air.ts';
import { dayCharts } from './charts.ts';
import { dayForecast } from './day.ts';
import { issuedLabel, measuredLabel, windText } from './format.ts';
import { gaugeMarker, ringOffset } from './gauge.ts';
import { locationForecast, placeSummary } from './views.ts';

const now = zagrebToUtc(2026, 12, 29, 14, 30);
const start = zagrebToUtc(2026, 12, 29, 14);
// 30 hourly steps from 29.12 14:00; rain and wind on 30.12 from 12:00
const hour = (h: number): Step => [start + h * 3600, 5 + h / 10, '2', h > 20 ? 'NW2' : 'C0', h >= 22 ? 0.4 : 0, 0];

function file(patch: Partial<LocationFile> = {}): LocationFile {
  return {
    v: 1,
    code: 'SPLIT',
    run: { hour: 12, issued: now - 3600 },
    steps: Array.from({ length: 30 }, (_, h) => hour(h)),
    days: [
      { date: '2026-12-29', lo: 3.6, hi: 7.4, pop: 0, mm: 0, symbol: '2' },
      { date: '2026-12-30', lo: 5.9, hi: 7.9, pop: 40, mm: 3.2, symbol: '12' },
    ],
    now: null,
    warnings: [],
    ...patch,
  };
}

const station = (patch: Partial<AirStation> = {}): AirStation => ({
  id: 1,
  name: 'A',
  kind: 'background',
  area: 'urban',
  network: 'N',
  km: 1,
  t: now - 3600,
  aqi: 50,
  main: 'pm25',
  p: {},
  ...patch,
});

describe('location views', () => {
  it('builds the main screen of a location', () => {
    const f = locationForecast(file(), now, undefined);
    expect(f?.current.temp).toBe(5);
    expect(f?.days.map(d => d.date)).toEqual(['2026-12-29', '2026-12-30']);
    expect(f?.hours[0]).toMatchObject({ kind: 'step', now: true });
    expect(f?.rainLine).toBe(false);
    expect(f?.stale).toBeNull();
    expect(locationForecast(file({ run: { hour: 0, issued: now - 7 * 3600 } }), now, undefined)?.stale).toBe(
      now - 7 * 3600,
    );
    expect(locationForecast(file({ steps: [] }), now, undefined)).toBeNull();
  });

  it('shows air quality only with a recent reading', () => {
    expect(locationForecast(file({ air: [station()] }), now, undefined)?.air?.id).toBe(1);
    expect(locationForecast(file({ air: [station({ t: now - 7 * 3600 })] }), now, undefined)?.air).toBeNull();
  });

  it('builds a day of the drawer and nothing past the last day', () => {
    const d = dayForecast(file(), 1, now, undefined);
    expect(d?.day.date).toBe('2026-12-30');
    expect(d?.steps).toHaveLength(20);
    expect(dayForecast(file(), 5, now, undefined)).toBeNull();
  });

  it('summarises a location card', () => {
    const warning = { area: 'HR027', level: 2 as const, type: 'Wind', title: 'x', onset: now - 60, expires: now + 60 };
    expect(placeSummary(file({ warnings: [warning] }), now)).toMatchObject({ symbol: '2', temp: 5, warning: true });
  });
});

describe('day charts', () => {
  it('rounds the geometry and finds the extremes', () => {
    const steps = dayForecast(file(), 1, now, undefined)?.steps ?? [];
    const c = dayCharts('2026-12-30', steps, file().steps, 340);
    expect(c?.pw).toBe(294);
    expect(c?.ticks.map(t => t.x)).toEqual([0, 73.5, 147, 220.5]);
    expect(c?.temp.lo).toBeCloseTo(6);
    expect(c?.temp.hi).toBeCloseTo(7.9);
    expect(c?.temp.marks).toHaveLength(2);
    expect(c?.wind.summary).toBe('Up to Moderate · 5.5–10.7 m/s');
    expect(c?.rain.total).toBe(3.2);
    const numbers = [...(c?.wind.bars ?? []), ...(c?.rain.bars ?? [])].flatMap(b => [b.x, b.y, b.w, b.h]);
    expect(numbers.every(n => Math.round(n * 10) / 10 === n)).toBe(true);
    expect(dayCharts('2026-12-30', [], [], 340)).toBeNull();
  });
});

describe('labels', () => {
  it('formats wind, the old-forecast footer and the air reading time', () => {
    expect(windText(null)).toBe('–');
    expect(windText({ station: 'x', km: 1, t: now, temp: 1, windDir: 'C', wind: 1, humidity: 1 })).toBe('Calm');
    expect(windText({ station: 'x', km: 1, t: now, temp: 1, windDir: 'SE', wind: 2.4, humidity: 1 })).toBe('SE 2 m/s');
    expect(issuedLabel(now - 7 * 3600, now, '24')).toBe('Forecast from 07:30');
    expect(issuedLabel(zagrebToUtc(2026, 12, 28, 20), now, '24')).toBe('Forecast from Mon 20:00');
    expect(measuredLabel(zagrebToUtc(2026, 12, 29, 11), now, '24')).toBe('Measured at 11:00');
    expect(measuredLabel(zagrebToUtc(2026, 12, 28, 23), now, '12')).toBe('Measured yesterday at 11:00 PM');
  });

  it('explains only the station kinds present', () => {
    const notes = kindNotes([station(), station({ id: 2, kind: 'traffic' })]);
    expect(notes).toHaveLength(2);
    expect(notes[1]).toContain('Traffic stations');
  });

  it('places the gauge marker and fills the rings once grown', () => {
    expect(gaugeMarker(0)).toEqual([18, 112]);
    expect(gaugeMarker(500)).toEqual([202, 112]);
    expect(ringOffset(50, false)).toBeGreaterThan(ringOffset(50, true));
  });
});
