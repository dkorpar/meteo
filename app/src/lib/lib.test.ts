import { describe, expect, it } from 'vitest';
import type { StaticLocation, Step, Warning } from '../../../shared/types.ts';
import { zagrebToUtc } from '../../../shared/zagreb-time.ts';
import {
  currentIndex,
  daySteps,
  intervalLabel,
  levelsByArea,
  nextHours,
  stepIntervals,
  todayWarnings,
  visibleDays,
  warningsOn,
} from './forecast.ts';
import { dayLong, dayShort, deg, hourLabel, stepLabel, temp, windowLabel } from './format.ts';
import { nearest, search } from './locations.ts';

const at = (d: number, h: number) => zagrebToUtc(2026, 12, d, h);
const step = (t: number, pop = 0): Step => [t, 5, '1', 'C0', 0, pop];

// Hourly to 31.12 06:00, then 3-hourly, then 6-hourly, like the 7d feed
const steps: Step[] = [
  ...Array.from({ length: 41 }, (_, i) => step(at(29, 14) + i * 3600)),
  ...Array.from({ length: 6 }, (_, i) => step(at(31, 9) + i * 3 * 3600)),
  ...Array.from({ length: 4 }, (_, i) => step(zagrebToUtc(2027, 1, 1, 6) + i * 6 * 3600)),
];

describe('forecast views', () => {
  it('finds the current step', () => {
    expect(currentIndex(steps, at(29, 15) + 1800)).toBe(1);
    expect(currentIndex(steps, at(29, 10))).toBe(0);
  });

  it('returns the current step plus 24 hours', () => {
    const hours = nextHours(steps, at(29, 15) + 60);
    expect(hours[0]?.[0]).toBe(at(29, 15));
    expect(hours).toHaveLength(25);
  });

  it('limits days to today onwards, at most 7', () => {
    const days = [
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
    ].map(date => ({ date, lo: 0, hi: 1, pop: 0, mm: 0, symbol: '1' }));
    const visible = visibleDays(days, at(29, 12));
    expect(visible.map(d => d.date)).toEqual([
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
    ]);
  });

  it('returns a day from the current step and labels its resolution', () => {
    const today = daySteps(steps, '2026-12-29', at(29, 20) + 60);
    expect(today[0]?.[0]).toBe(at(29, 20));
    expect(intervalLabel(stepIntervals(today, steps))).toBe('Hourly');
    expect(intervalLabel(stepIntervals(daySteps(steps, '2026-12-31', 0), steps))).toBe('Hourly, then every 3 hours');
    expect(intervalLabel(stepIntervals(daySteps(steps, '2027-01-01', 0), steps))).toBe('Every 6 hours');
    expect(intervalLabel(stepIntervals(daySteps(steps, '2027-01-02', 0), steps))).toBe('Every 6 hours');
  });

  const w = (area: string, level: 2 | 3 | 4, onset: number, expires: number): Warning => ({
    area,
    level,
    type: 'Wind',
    title: 'x',
    onset,
    expires,
  });
  const warnings = [
    w('HR018', 2, at(29, 9), at(29, 12)),
    w('HR018', 3, at(29, 18), at(30, 6)),
    w('HR027', 2, at(30, 10), at(30, 20)),
  ];

  it('buckets warnings by Zagreb day and drops expired ones', () => {
    const now = at(29, 13);
    expect(todayWarnings(warnings, now).map(x => x.level)).toEqual([3]);
    expect(warningsOn(warnings, '2026-12-30', now).map(x => x.area)).toEqual(['HR018', 'HR027']);
    expect(levelsByArea(warnings, '2026-12-30', now)).toEqual({ HR018: 3, HR027: 2 });
  });
});

describe('format', () => {
  it('converts and rounds temperatures', () => {
    expect(temp(-0.5, 'C')).toBe(-0);
    expect(deg(12.4, 'C')).toBe('12°');
    expect(deg(10, 'F')).toBe('50°');
    expect(deg(-17.8, 'F')).toBe('0°');
  });

  it('formats hours in Zagreb time for both clocks', () => {
    expect(hourLabel(at(29, 0), '24')).toBe('00');
    expect(hourLabel(at(29, 0), '12')).toBe('12 AM');
    expect(hourLabel(at(29, 14), '12')).toBe('2 PM');
    expect(stepLabel(at(29, 9), '24')).toBe('09:00');
  });

  it('names days relative to today', () => {
    expect(dayShort('2026-12-29', '2026-12-29')).toBe('Today');
    expect(dayShort('2026-12-30', '2026-12-29')).toBe('Wed');
    expect(dayLong('2026-12-30', '2026-12-29')).toBe('Tomorrow');
    expect(dayLong('2026-12-31', '2026-12-29')).toBe('Thursday');
  });

  it('describes warning windows', () => {
    const now = at(29, 13);
    expect(windowLabel(at(29, 9), zagrebToUtc(2026, 12, 29, 23, 59) + 59, now, '24')).toBe('until 23:59');
    expect(windowLabel(at(29, 14), at(29, 21), now, '24')).toBe('14:00 to 21:00');
    expect(windowLabel(at(29, 21), at(30, 10), now, '24')).toBe('21:00 to 10:00 tomorrow');
    expect(windowLabel(at(29, 9), at(30, 12), now, '24')).toBe('until 12:00 tomorrow');
  });
});

describe('locations', () => {
  const list: StaticLocation[] = [
    {
      code: 'ZRAČNA LUKA ZAGREB',
      slug: 'zracna-luka-zagreb',
      name: 'Zračna luka Zagreb',
      county: 'Zagrebačka',
      area: 'HR011',
      lat: 45.74,
      lon: 16.07,
    },
    {
      code: 'ĐAKOVO',
      slug: 'dakovo',
      name: 'Đakovo',
      county: 'Osječko-baranjska',
      area: 'HR024',
      lat: 45.31,
      lon: 18.41,
    },
    {
      code: 'SPLIT',
      slug: 'split',
      name: 'Split',
      county: 'Splitsko-dalmatinska',
      area: 'HR027',
      lat: 43.51,
      lon: 16.44,
    },
    {
      code: 'ZRAČNA LUKA SPLIT',
      slug: 'zracna-luka-split',
      name: 'Zračna luka Split',
      county: 'Splitsko-dalmatinska',
      area: 'HR027',
      lat: 43.54,
      lon: 16.3,
    },
  ];

  it('searches without diacritics, names starting with the query first', () => {
    expect(search(list, 'dakovo').map(l => l.code)).toEqual(['ĐAKOVO']);
    expect(search(list, 'zracna').map(l => l.code)).toEqual(['ZRAČNA LUKA SPLIT', 'ZRAČNA LUKA ZAGREB']);
    expect(search(list, 'split').map(l => l.code)).toEqual(['SPLIT', 'ZRAČNA LUKA SPLIT']);
    expect(search(list, 'splitsko').length).toBe(2);
  });

  it('finds the nearest location', () => {
    expect(nearest(list, 43.508, 16.44)?.code).toBe('SPLIT');
    expect(nearest(list, 45.8, 16.0)?.code).toBe('ZRAČNA LUKA ZAGREB');
  });
});
