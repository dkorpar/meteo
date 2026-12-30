// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LocationFile, Step } from '../../../shared/types.ts';
import { zagrebToUtc } from '../../../shared/zagreb-time.ts';
import { clock } from '../state/clock.ts';
import {
  addLocation,
  CROATIA,
  clearHere,
  DEFAULT_CODE,
  pagesOf,
  places,
  removeLocation,
  select,
  selectedPage,
  setHere,
  swipePagesOf,
} from '../state/places.ts';
import { ui } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { LocationView } from './LocationView.tsx';
import { MainScreen } from './MainScreen.tsx';

const now = zagrebToUtc(2026, 12, 29, 14, 30);
const hour = (h: number, pop = 0): Step => [zagrebToUtc(2026, 12, 29, 14) + h * 3600, 5 + h / 10, '2', 'C0', 0, pop];

function file(patch: Partial<LocationFile> = {}): LocationFile {
  return {
    v: 1,
    code: 'SPLIT',
    run: { hour: 12, issued: now - 3600 },
    steps: Array.from({ length: 30 }, (_, h) => hour(h)),
    days: [{ date: '2026-12-29', lo: 3.6, hi: 12.4, pop: 40, mm: 1, symbol: '2' }],
    now: { station: 'Split-Marjan', km: 1, t: now, temp: 9, windDir: 'SE', wind: 2.4, humidity: 67 },
    warnings: [],
    ...patch,
  };
}

function show(f: LocationFile) {
  weather.set({ files: { split: f }, failed: {}, warnings: [] });
  return render(<LocationView page="SPLIT" code="SPLIT" />);
}

beforeEach(() => clock.set(now));
afterEach(cleanup);

describe('main screen', () => {
  it('shows the current step, L before H and the stats', () => {
    const { container } = show(file());
    expect(container.querySelector('[data-testid=temp]')?.textContent).toBe('5°');
    expect(container.querySelector('[data-testid=hl]')?.textContent).toBe('L 4° · H 12°');
    expect(container.querySelector('[data-testid=hour-time]')?.textContent).toBe('Now');
    expect([...container.querySelectorAll('[data-testid=stat-value]')].map(e => e.textContent)).toEqual([
      'SE 2 m/s',
      '67%',
      '40%',
    ]);
    expect(container.querySelectorAll('[data-testid=hour]')).toHaveLength(25);
  });

  it('reserves the hourly rain line only when an hour has one', () => {
    expect(show(file()).container.querySelectorAll('[data-testid=hour-pop]')).toHaveLength(0);
    cleanup();
    const wet = file({ steps: [hour(0), hour(1, 30), ...Array.from({ length: 20 }, (_, h) => hour(h + 2))] });
    const p = [...show(wet).container.querySelectorAll('[data-testid=hour-pop]')].map(e => e.textContent);
    expect(p).toHaveLength(22);
    expect(p.slice(0, 2)).toEqual(['', '30%']);
  });

  it('hides the 7-day rain chance below 10 %', () => {
    const dry = file({ days: [{ date: '2026-12-29', lo: 1, hi: 2, pop: 0, mm: 0, symbol: '1' }] });
    expect(show(dry).container.querySelector('[data-testid=day] [data-testid=rain]')?.textContent).toBe('');
  });

  it.each([
    [2, 'yellow'],
    [3, 'orange'],
    [4, 'red'],
  ] as const)('shows a level %i warning as a %s card with the count of the others', (level, style) => {
    const w = { area: 'HR027', type: 'Wind', title: 'Warning', onset: now - 60, expires: now + 3600 };
    const f = file({
      warnings: [
        { ...w, level },
        { ...w, level: 2, type: 'Rain' },
      ],
    });
    const card = show(f).container.querySelector('[data-testid=alert]');
    expect(card?.getAttribute('data-style')).toBe(style);
    expect(card?.textContent).toContain('+1 more');
  });

  it('shows no warning card when the warning ended', () => {
    const f = file({
      warnings: [{ area: 'HR027', level: 2, type: 'Wind', title: 'x', onset: now - 7200, expires: now - 60 }],
    });
    expect(show(f).container.querySelector('[data-testid=alert]')).toBeNull();
  });

  it('shows the stale line for an old forecast', () => {
    const { container } = show(file({ run: { hour: 0, issued: now - 7 * 3600 } }));
    expect(container.querySelector('[data-testid=stale]')?.textContent).toBe('Forecast from 07:30');
  });
});

describe('places', () => {
  beforeEach(() => {
    act(() => places.set({ saved: [DEFAULT_CODE], selected: null, here: null }));
  });

  it('restores Zagreb-Grič when the last location is removed without My location', () => {
    removeLocation(DEFAULT_CODE);
    expect(places.get().saved).toEqual([DEFAULT_CODE]);
  });

  it('puts My location first and selects it when nothing else was chosen', () => {
    addLocation('SPLIT');
    setHere('ZADAR', 44.1, 15.2);
    expect(pagesOf(places.get())[0]).toBe('@here');
    expect(places.get().selected).toBe('SPLIT');
    places.set({ saved: [DEFAULT_CODE], selected: null, here: null });
    setHere('ZADAR', 44.1, 15.2);
    expect(places.get().selected).toBe('@here');
    clearHere();
    expect(places.get().selected).toBe(DEFAULT_CODE);
  });
});

describe('Croatia page', () => {
  beforeEach(() => {
    localStorage.clear();
    act(() => places.set({ saved: [DEFAULT_CODE, 'SPLIT'], selected: null, here: null }));
  });

  it('comes first in the swipe order but is never the default page', () => {
    setHere('ZADAR', 44.1, 15.2);
    expect(swipePagesOf(places.get())).toEqual([CROATIA, '@here', DEFAULT_CODE, 'SPLIT']);
    expect(selectedPage(places.get())).toBe('@here');
    clearHere();
    expect(selectedPage(places.get())).toBe(DEFAULT_CODE);
  });

  it('is selectable but not remembered for the next launch', () => {
    select('SPLIT');
    select(CROATIA);
    expect(selectedPage(places.get())).toBe(CROATIA);
    expect(localStorage.getItem('meteo.selected')).toBe('"SPLIT"');
  });

  it('shows a page indicator item for Croatia and opens Locations on tap', () => {
    weather.set({ files: {}, failed: {}, warnings: [] });
    const { getByLabelText } = render(<MainScreen onRefresh={async () => {}} />);
    const pill = getByLabelText('Locations, page 2 of 3');
    expect(pill.children).toHaveLength(3);
    fireEvent.click(pill);
    expect(ui.get().open).toContain('locations');
  });
});
