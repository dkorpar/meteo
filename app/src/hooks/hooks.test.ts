// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LocationFile, Step } from '../../../shared/types.ts';
import { zagrebToUtc } from '../../../shared/zagreb-time.ts';
import { clock } from '../state/clock.ts';
import { CROATIA, DEFAULT_CODE, places } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { ui } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { useAirDrawer } from './useAirDrawer.ts';
import { useLocationsPanel } from './useLocationsPanel.ts';
import { useLocationView } from './useLocationView.ts';
import { useMainScreen } from './useMainScreen.ts';
import { useSearchSheet } from './useSearchSheet.ts';
import { useSettingsSheet } from './useSettingsSheet.ts';

const now = zagrebToUtc(2026, 12, 29, 14, 30);
const hour = (h: number): Step => [zagrebToUtc(2026, 12, 29, 14) + h * 3600, 5, '2', 'C0', 0, 0];
const file: LocationFile = {
  v: 1,
  code: 'SPLIT',
  run: { hour: 12, issued: now - 3600 },
  steps: Array.from({ length: 30 }, (_, h) => hour(h)),
  days: [{ date: '2026-12-29', lo: 3, hi: 9, pop: 0, mm: 0, symbol: '2' }],
  now: null,
  warnings: [],
};

beforeEach(() => {
  localStorage.clear();
  clock.set(now);
  settings.set({ unit: 'C', clock: '24' });
  places.set({ saved: [DEFAULT_CODE, 'SPLIT'], selected: 'SPLIT', here: null });
  weather.set({ files: { split: file }, failed: {}, warnings: [] });
  ui.set({ open: [], day: 0, airStation: 0, croatiaDay: 0, croatiaCounty: null, editing: false });
});
afterEach(cleanup);

describe('useMainScreen', () => {
  it('lists the page dots with Croatia first and the selected page current', () => {
    const { result } = renderHook(() => useMainScreen());
    expect(result.current.dots.map(d => [d.kind, d.current])).toEqual([
      ['croatia', false],
      ['place', false],
      ['place', true],
    ]);
    expect(result.current.pagesLabel).toBe('Locations, page 3 of 3');
    act(() => places.set({ ...places.get(), selected: CROATIA }));
    expect(result.current.croatia).toBe(true);
  });
});

describe('useLocationView', () => {
  it('is loading without a file, failed after an error and ready with one', () => {
    const { result } = renderHook(() => useLocationView('ZADAR', 'ZADAR'));
    expect(result.current.status).toBe('loading');
    act(() => weather.set({ ...weather.get(), failed: { zadar: true } }));
    expect(result.current.status).toBe('failed');
    const ready = renderHook(() => useLocationView('SPLIT', 'SPLIT')).result.current;
    expect(ready.status).toBe('ready');
    expect(ready.forecast?.current.temp).toBe(5);
  });

  it('opens the day drawer at the tapped day', () => {
    const { result } = renderHook(() => useLocationView('SPLIT', 'SPLIT'));
    act(() => result.current.forecast?.onOpenDay(1));
    expect(ui.get()).toMatchObject({ open: ['day'], day: 1 });
  });
});

describe('useAirDrawer', () => {
  it('has nothing to show without a recent reading', () => {
    act(() => ui.set({ ...ui.get(), open: ['air'] }));
    const { result } = renderHook(() => useAirDrawer());
    expect(result.current.open).toBe(false);
    expect(result.current.view).toBeNull();
  });
});

describe('useSettingsSheet', () => {
  it('changes and stores the unit', () => {
    const { result } = renderHook(() => useSettingsSheet());
    act(() => result.current.onUnit('F'));
    expect(result.current.unit).toBe('F');
    expect(JSON.parse(localStorage.getItem('meteo.settings') ?? '{}').unit).toBe('F');
  });
});

describe('useSearchSheet', () => {
  it('marks saved locations and starts a fresh search on every opening', async () => {
    const { result } = renderHook(() => useSearchSheet());
    act(() => ui.set({ ...ui.get(), open: ['search'] }));
    await waitFor(() => expect(result.current.count).toMatch(/of 323 locations/));
    act(() => result.current.onQuery('split'));
    await waitFor(() => expect(result.current.results[0]?.code).toBe('SPLIT'));
    expect(result.current.results[0]?.added).toBe(true);
    act(() => ui.set({ ...ui.get(), open: [] }));
    act(() => ui.set({ ...ui.get(), open: ['search'] }));
    expect(result.current.query).toBe('');
  });
});

describe('useLocationsPanel', () => {
  it('counts the counties with a warning today', () => {
    const warning = { area: 'HR027', level: 2 as const, type: 'Wind', title: 'x', onset: now - 60, expires: now + 60 };
    act(() => weather.set({ ...weather.get(), warnings: [warning, { ...warning, area: 'HR028' }] }));
    const { result } = renderHook(() => useLocationsPanel());
    expect(result.current.croatia.summary).toBe('⚠︎ Warnings in 2 counties today');
    expect(result.current.cards.map(c => [c.code, c.selected])).toEqual([
      [DEFAULT_CODE, false],
      ['SPLIT', true],
    ]);
  });
});
