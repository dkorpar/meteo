// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AirStation, LocationFile, Step } from '../../../shared/types.ts';
import { zagrebToUtc } from '../../../shared/zagreb-time.ts';
import { CATEGORIES } from '../lib/air.ts';
import { clock } from '../state/clock.ts';
import { places } from '../state/places.ts';
import { ui } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { AirDrawer } from './AirDrawer.tsx';
import { LocationView } from './LocationView.tsx';

const now = zagrebToUtc(2026, 12, 30, 12, 20);
const hour = (h: number): Step => [zagrebToUtc(2026, 12, 30, 12) + h * 3600, 5, '2', 'C0', 0, 0];

const station = (patch: Partial<AirStation> = {}): AirStation => ({
  id: 280,
  name: 'Mirogojska cesta',
  kind: 'background',
  area: 'urban',
  network: 'Grada Zagreba',
  km: 2.2,
  t: zagrebToUtc(2026, 12, 30, 11),
  aqi: 111,
  main: 'pm25',
  p: { pm25: [39.4, 111], pm10: [48, 44], no2: [53.1, 25] },
  ...patch,
});

function file(air?: AirStation[]): LocationFile {
  return {
    v: 1,
    code: 'SPLIT',
    run: { hour: 12, issued: now - 3600 },
    steps: Array.from({ length: 30 }, (_, h) => hour(h)),
    days: [{ date: '2026-12-30', lo: 3, hi: 9, pop: 0, mm: 0, symbol: '2' }],
    now: null,
    warnings: [],
    ...(air ? { air } : {}),
  };
}

function show(f: LocationFile) {
  weather.set({ files: { split: f }, failed: {}, warnings: [] });
  return render(<LocationView page="SPLIT" code="SPLIT" />);
}

beforeEach(() => {
  clock.set(now);
  places.set({ saved: ['SPLIT'], selected: 'SPLIT', here: null });
  ui.set({ ...ui.get(), open: [], airStation: 0 });
});
afterEach(cleanup);

describe('air-quality card', () => {
  it('shows the primary station with its category colour', () => {
    const card = show(file([station()])).container.querySelector('[data-testid=air]');
    expect(card?.querySelector('[data-testid=air-category]')?.textContent).toBe('Unhealthy for sensitive groups');
    expect(card?.querySelector('[data-testid=aqi-badge]')?.getAttribute('data-colour')).toBe('#F99049');
    expect(card?.textContent).toContain('Mirogojska cesta · 2.2 km');
    const known = show(file([station({ district: 'Gornji grad - Medveščak' })])).container;
    expect(known.querySelector('[data-testid=air]')?.textContent).toContain(
      'Mirogojska cesta · Gornji grad - Medveščak · 2.2 km',
    );
    expect(card?.getAttribute('aria-label')).toBe('Air quality 111, Unhealthy for sensitive groups. Open details');
  });

  it.each([
    [10, 'Good'],
    [75, 'Moderate'],
    [175, 'Unhealthy'],
    [250, 'Very unhealthy'],
    [350, 'Hazardous'],
  ])('labels AQI %i as %s', (aqi, name) => {
    const card = show(file([station({ aqi })])).container.querySelector('[data-testid=air]');
    expect(card?.querySelector('[data-testid=air-category]')?.textContent).toBe(name);
    expect(card?.querySelector('[data-testid=aqi-badge]')?.getAttribute('data-colour')).toBe(
      CATEGORIES.find(c => c.name === name)?.colour,
    );
  });

  it('is hidden without stations, with an empty list and with a reading over 6 h old', () => {
    expect(show(file()).container.querySelector('[data-testid=air]')).toBeNull();
    cleanup();
    expect(show(file([])).container.querySelector('[data-testid=air]')).toBeNull();
    cleanup();
    const old = station({ t: now - 7 * 3600 });
    expect(show(file([old])).container.querySelector('[data-testid=air]')).toBeNull();
  });

  it('opens the drawer at the primary station', () => {
    act(() => ui.set({ ...ui.get(), airStation: 2 }));
    const card = show(file([station()])).container.querySelector('[data-testid=air]') as HTMLElement;
    fireEvent.click(card);
    expect(ui.get().open).toContain('air');
    expect(ui.get().airStation).toBe(0);
  });
});

describe('air-quality drawer', () => {
  const list = [
    station(),
    station({
      id: 155,
      name: 'Zagreb-1',
      district: 'Trnje',
      kind: 'traffic',
      km: 1.4,
      aqi: 135,
      p: { pm25: [49.3, 135], so2: [5.7, 3] },
    }),
  ];

  function drawer(air: AirStation[]) {
    weather.set({ files: { split: file(air) }, failed: {}, warnings: [] });
    act(() => ui.set({ ...ui.get(), open: ['air'], airStation: 0 }));
    return render(<AirDrawer />).container;
  }

  it('shows the gauge, the note and one ring per measured pollutant', () => {
    const c = drawer(list);
    expect(c.querySelector('[data-testid=air-aqi]')?.textContent).toBe('111');
    expect(c.querySelector('[data-testid=air-station]')?.textContent).toBe('Mirogojska cesta');
    expect(c.textContent).toContain('Mostly PM2.5 · Measured at 11:00');
    expect([...c.querySelectorAll('[data-testid=ring]')].map(r => r.getAttribute('data-pollutant'))).toEqual([
      'PM2.5',
      'PM10',
      'NO₂',
    ]);
    expect([...c.querySelectorAll('[data-testid=ring-category]')].map(r => r.textContent)).toEqual([
      'Sensitive groups',
      'Good',
      'Good',
    ]);
  });

  it('lists the stations, marks the one on the card and switches on tap', () => {
    const c = drawer(list);
    const rows = [...c.querySelectorAll('[data-testid=air-row]')] as HTMLElement[];
    expect(rows.map(r => r.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(rows[0]?.querySelector('[data-testid=air-primary]')).not.toBeNull();
    expect(rows[1]?.textContent).toContain('Zagreb-1 · Trnje');
    expect(rows[1]?.textContent).toContain('Traffic · urban · 1.4 km');
    act(() => fireEvent.click(rows[1] as HTMLElement));
    expect(c.querySelector('[data-testid=air-aqi]')?.textContent).toBe('135');
    expect(c.querySelector('[data-testid=air-station]')?.textContent).toBe('Zagreb-1 · Trnje');
    expect([...c.querySelectorAll('[data-testid=ring]')].map(r => r.getAttribute('data-pollutant'))).toEqual([
      'PM2.5',
      'SO₂',
    ]);
  });

  it('explains only the station kinds present, and nothing for a single station', () => {
    const why = drawer(list).querySelector('[data-testid=air-why]')?.textContent ?? '';
    expect(why).toContain('Background stations');
    expect(why).toContain('Traffic stations');
    expect(why).not.toContain('Industrial stations');
    cleanup();
    expect(drawer([station()]).querySelector('[data-testid=air-why]')).toBeNull();
  });
});
