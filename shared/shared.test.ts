import { describe, expect, it } from 'vitest';
import locations from '../app/src/static/locations.json' with { type: 'json' };
import { displayName } from './names.ts';
import { fold, slugify } from './slug.ts';
import { sunTimes } from './sun.ts';
import { dayVariant, groupOf, isNight } from './symbols.ts';
import { addDays, dayStart, parseDmy, zagrebDate, zagrebParts, zagrebToUtc } from './zagreb-time.ts';

describe('slug', () => {
  it.each([
    ['ZAGREB-GRIČ', 'zagreb-gric'],
    ['NP KRKA - LOZOVAC', 'np-krka-lozovac'],
    ['SV. NEDELJA', 'sv-nedelja'],
    ['ĐAKOVO', 'dakovo'],
    ['ZRAČNA LUKA ZAGREB', 'zracna-luka-zagreb'],
  ])('%s -> %s', (code, slug) => expect(slugify(code)).toBe(slug));

  it('matches every entry of the hand-maintained locations list', () => {
    const seen = new Set<string>();
    for (const l of locations) {
      expect(l.slug).toBe(slugify(l.code));
      expect(l.name).toBe(displayName(l.code));
      expect(l.area).toMatch(/^HR0(1[1-9]|2\d|3[01])$/);
      expect(Number.isFinite(l.lat) && Number.isFinite(l.lon)).toBe(true);
      expect(seen.has(l.slug)).toBe(false);
      seen.add(l.slug);
    }
    expect(seen.size).toBe(323);
  });

  it('folds diacritics', () =>
    expect(fold('Čakovec Šibenik Žminj Đurđevac Ćićarija')).toBe('cakovec sibenik zminj durdevac cicarija'));
});

describe('displayName', () => {
  it.each([
    ['ZAGREB-GRIČ', 'Zagreb-Grič'],
    ['BIOGRAD NA MORU', 'Biograd na Moru'],
    ['NP KRKA - LOZOVAC', 'NP Krka - Lozovac'],
    ['ZRAČNA LUKA SPLIT', 'Zračna luka Split'],
  ])('%s -> %s', (code, name) => expect(displayName(code)).toBe(name));
});

describe('symbols', () => {
  const expected: Record<string, string> = {
    1: 'clear',
    2: 'partly',
    3: 'partly',
    4: 'cloudy',
    5: 'cloudy',
    6: 'cloudy',
    7: 'fog',
    8: 'fog',
    9: 'fog',
    10: 'fog',
    11: 'fog',
    12: 'rain',
    13: 'rain',
    14: 'rain',
    15: 'storm',
    16: 'storm',
    17: 'storm',
    18: 'storm',
    19: 'sleet',
    20: 'sleet',
    21: 'sleet',
    22: 'snow',
    23: 'snow',
    24: 'snow',
    25: 'storm',
    26: 'rain',
    27: 'rain',
    28: 'rain',
    29: 'storm',
    30: 'storm',
    31: 'storm',
    32: 'storm',
    33: 'sleet',
    34: 'sleet',
    35: 'sleet',
    36: 'snow',
    37: 'snow',
    38: 'snow',
    39: 'rain',
    40: 'snow',
    41: 'snow',
    42: 'rain',
  };
  it('maps all 42 codes and their night variants', () => {
    for (const [code, group] of Object.entries(expected)) {
      expect(groupOf(code)).toBe(group);
      expect(groupOf(`${code}n`)).toBe(group);
    }
  });
  it('treats unknown symbols as cloudy', () => {
    expect(groupOf('-')).toBe('cloudy');
    expect(groupOf('99')).toBe('cloudy');
  });
  it('detects night and strips it', () => {
    expect(isNight('4n')).toBe(true);
    expect(isNight('4')).toBe(false);
    expect(dayVariant('1n')).toBe('1');
  });
});

describe('zagreb time', () => {
  it('converts winter and summer local times', () => {
    expect(zagrebToUtc(2026, 12, 29, 14)).toBe(Date.UTC(2026, 11, 29, 13) / 1000);
    expect(zagrebToUtc(2026, 7, 1, 14)).toBe(Date.UTC(2026, 6, 1, 12) / 1000);
  });
  it('handles the spring-forward day (29.3.2026)', () => {
    expect(zagrebToUtc(2026, 3, 29, 1)).toBe(Date.UTC(2026, 2, 29, 0) / 1000);
    expect(zagrebToUtc(2026, 3, 29, 3)).toBe(Date.UTC(2026, 2, 29, 1) / 1000);
  });
  it('handles the fall-back day (25.10.2026)', () => {
    expect(zagrebToUtc(2026, 10, 25, 1)).toBe(Date.UTC(2026, 9, 24, 23) / 1000);
    expect(zagrebToUtc(2026, 10, 25, 4)).toBe(Date.UTC(2026, 9, 25, 3) / 1000);
  });
  it('round-trips parts and dates', () => {
    const t = zagrebToUtc(2026, 12, 31, 23, 30);
    expect(zagrebParts(t)).toMatchObject({ year: 2026, month: 12, day: 31, hour: 23, minute: 30, weekday: 4 });
    expect(zagrebDate(t)).toBe('2026-12-31');
    expect(dayStart('2027-01-01')).toBe(Date.UTC(2026, 11, 31, 23) / 1000);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('parses DHMZ dates with and without the trailing dot', () => {
    expect(parseDmy('29.12.2026.')).toEqual([2026, 12, 29]);
    expect(parseDmy(' 1.2.2026 ')).toEqual([2026, 2, 1]);
    expect(parseDmy('x')).toBeNull();
  });
});

describe('sun times', () => {
  const utc = (iso: string) => Date.parse(iso) / 1000;
  // Reference: sunrise-sunset.org for Zagreb (45.8144, 15.9780)
  it.each([
    ['2026-06-21', '2026-06-21T03:06:00Z', '2026-06-21T18:49:48Z'],
    ['2026-12-30', '2026-12-30T06:37:02Z', '2026-12-30T15:20:05Z'],
    ['2026-03-29', '2026-03-29T04:41:36Z', '2026-03-29T17:20:05Z'],
  ])('Zagreb on %s within a minute', (date, rise, set) => {
    const sun = sunTimes(date, 45.8144, 15.978);
    expect(Math.abs((sun.rise ?? 0) - utc(rise))).toBeLessThan(60);
    expect(Math.abs((sun.set ?? 0) - utc(set))).toBeLessThan(60);
  });
  it('has no sunrise in the polar night', () => {
    expect(sunTimes('2026-12-21', 80, 15)).toEqual({ rise: null, set: null });
  });
});
