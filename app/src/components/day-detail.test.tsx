// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LocationFile, Step } from '../../../shared/types.ts';
import { zagrebToUtc } from '../../../shared/zagreb-time.ts';
import { clock } from '../state/clock.ts';
import { places } from '../state/places.ts';
import { ui } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { DayDrawer } from './DayDrawer.tsx';
import { LocationView } from './LocationView.tsx';

const now = zagrebToUtc(2026, 12, 29, 14, 30);
const start = zagrebToUtc(2026, 12, 29, 14);
// 30 hourly steps from 29.12 14:00; rain on 30.12 from 12:00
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

const own = { station: 'Split-Marjan', t: zagrebToUtc(2026, 12, 29, 14), temp: 9.4, symbol: '1' };

function show(f: LocationFile) {
  weather.set({ files: { split: f }, failed: {}, warnings: [] });
  return render(<LocationView page="SPLIT" code="SPLIT" />);
}

beforeEach(() => clock.set(now));
afterEach(cleanup);

describe('hero with the own station', () => {
  it('shows the measured temperature and weather in the hero and in "Now"', () => {
    const { container, getByText } = show(file({ own }));
    expect(container.querySelector('[data-testid=temp]')?.textContent).toBe('9°');
    expect(getByText('Clear')).toBeTruthy();
    // Today's range includes the measured 9.4°
    expect(container.querySelector('[data-testid=hl]')?.textContent).toBe('L 4° · H 9°');
    const first = container.querySelector('[data-testid=hour]');
    expect(first?.textContent).toBe('Now9°');
  });
  it('uses the forecast when the reading is over 2 hours old', () => {
    const { container, getByText } = show(file({ own: { ...own, t: now - 3 * 3600 } }));
    expect(container.querySelector('[data-testid=temp]')?.textContent).toBe('5°');
    expect(getByText('Partly cloudy')).toBeTruthy();
  });
});

describe('sunrise and sunset', () => {
  it('adds them between the hours once the coordinates are loaded', async () => {
    const { findAllByTestId, container } = show(file());
    const sun = await findAllByTestId('sun');
    expect(sun.map(e => e.textContent)).toEqual([
      expect.stringMatching(/^16:\d\dSunset$/),
      expect.stringMatching(/^07:\d\dSunrise$/),
    ]);
    // The sunset comes right after the 16:00 column
    const columns = [...(container.querySelector('[data-hours]')?.children ?? [])];
    expect(columns[columns.indexOf(sun[0] as Element) - 1]?.textContent).toMatch(/^16/);
  });
});

describe('day drawer', () => {
  function open(day: number, f: LocationFile) {
    act(() => {
      places.set({ saved: ['SPLIT'], selected: 'SPLIT', here: null });
      weather.set({ files: { split: f }, failed: {}, warnings: [] });
      ui.set({ ...ui.get(), open: ['day'], day });
    });
    return render(<DayDrawer />);
  }
  const warning = {
    area: 'HR027',
    level: 3 as const,
    type: 'Wind',
    title: 'Orange wind warning',
    onset: zagrebToUtc(2026, 12, 30, 0),
    expires: zagrebToUtc(2026, 12, 30, 23, 59) + 59,
  };

  it("lists the day's warnings in full, not as buttons", () => {
    const { getAllByTestId } = open(
      1,
      file({ warnings: [warning, { ...warning, level: 2, type: 'Rain', title: 'Yellow rain warning' }] }),
    );
    const alerts = getAllByTestId('alert');
    expect(alerts.map(a => a.textContent?.split(/Splitsko|00:00/)[0])).toEqual([
      'Orange wind warning',
      'Yellow rain warning',
    ]);
    expect(alerts.every(a => a.tagName === 'DIV')).toBe(true);
    expect(alerts[0]?.textContent).not.toContain('more');
    cleanup();
    // The warning is for tomorrow only
    expect(open(0, file({ warnings: [warning] })).queryAllByTestId('alert')).toHaveLength(0);
  });

  it('shows the strip and the three charts', () => {
    const { getByTestId, getAllByTestId } = open(1, file());
    expect(getAllByTestId('hour').map(e => e.querySelector('[data-testid=hour-time]')?.textContent)).toEqual([
      '00',
      '01',
      '02',
      '03',
      '04',
      '05',
      '06',
      '07',
      '08',
      '09',
      '10',
      '11',
      '12',
      '13',
      '14',
      '15',
      '16',
      '17',
      '18',
      '19',
    ]);
    expect(getByTestId('chart-temp').querySelector('svg')?.getAttribute('aria-label')).toBe(
      'Temperature from 6° to 8°',
    );
    expect(getByTestId('chart-wind').textContent).toContain('Up to Moderate · 5.5–10.7 m/s');
    // 0.4 mm an hour from 12:00 to 19:00
    expect(getByTestId('chart-rain').querySelector('[data-testid=chart-detail]')?.textContent).toBe('3.2 mm');
  });

  it('says when no rain is expected and widens today with the measured value', () => {
    const { getByTestId } = open(0, file({ own }));
    expect(getByTestId('chart-rain').textContent).toBe('RainNo rain expected');
    expect(getByTestId('day-hl').textContent).toBe('L 4° · H 9°');
  });
});
