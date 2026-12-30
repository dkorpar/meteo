import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LocationFile, StaticLocation, Step, Warning } from '../shared/types.ts';
import { zagrebToUtc } from '../shared/zagreb-time.ts';
import { parseBundle } from './air/fetch.ts';
import { newestTime, readBundle } from './air/parse.ts';
import { buildCurrent } from './build/current.ts';
import { buildDays, daySymbol } from './build/days.ts';
import { buildOutput } from './build/output.ts';
import { ownStation, stationKey } from './build/own.ts';
import { mergeWarnings } from './build/warnings.ts';
import { parseCap, parseCapTime } from './parse/cap.ts';
import { parseForecast7d, parseIssued, toSteps } from './parse/forecast7d.ts';
import { parseObservations } from './parse/observations.ts';
import { readFixture } from './state.ts';

const fixtures = new URL('./fixtures/', import.meta.url).pathname;
const fixture = (key: string) => {
  const body = readFixture(fixtures, key);
  if (!body) throw new Error(`missing fixture ${key}`);
  return body;
};
const locations = JSON.parse(
  readFileSync(new URL('../app/src/static/locations.json', import.meta.url), 'utf8'),
) as StaticLocation[];

const forecast = parseForecast7d(fixture('7d'));

describe('7d parser', () => {
  it('reads every location with run and issue time', () => {
    expect(forecast.steps.size).toBe(323);
    expect(forecast.runHour).toBeGreaterThanOrEqual(0);
    expect(parseIssued('Zadnja izmjena 29.12.2026. u 16:22.')).toBe(zagrebToUtc(2026, 12, 29, 16, 22));
    for (const loc of locations) expect(forecast.steps.get(loc.code)?.length).toBeGreaterThan(90);
  });

  it('keeps steps in strictly increasing time order', () => {
    for (const steps of forecast.steps.values()) {
      for (let i = 1; i < steps.length; i++) expect((steps[i] as Step)[0]).toBeGreaterThan((steps[i - 1] as Step)[0]);
    }
  });

  it('derives times from leadtime across the autumn DST change', () => {
    // 25.10.2026: 02:00 CEST -> 02:00 CET, so the local clock shows 02 twice
    const raw = ['00', '01', '02', '02', '03'].map((sat, i) => ({
      datum: '25.10.2026.',
      sat,
      leadtime: String(i + 1),
      fields: { t_2m: '5', simbol: '1n', vjetar: 'C0', oborina: '0.0', vjerojatnost: '0' },
    }));
    const steps = toSteps(raw, 'X');
    expect(steps.map(s => s[0] - (steps[0] as Step)[0])).toEqual([0, 3600, 7200, 10800, 14400]);
    expect((steps[0] as Step)[0]).toBe(Date.UTC(2026, 9, 24, 22) / 1000);
  });
});

describe('CAP parser', () => {
  it('accepts the space and the T time format', () => {
    expect(parseCapTime('2026-12-30 19:00:00+01:00')).toBe(Date.UTC(2026, 11, 30, 18) / 1000);
    expect(parseCapTime('2026-12-29T00:00:00+01:00')).toBe(Date.UTC(2026, 11, 28, 23) / 1000);
  });

  it('keeps English level 2-4 warnings, one per area', () => {
    const today = parseCap(fixture('cap0'));
    expect(today.identifier).toMatch(/^2\.49\./);
    expect(today.warnings).toEqual([]); // only green on the fixture day
    const tomorrow = parseCap(fixture('cap1'));
    expect(tomorrow.warnings.length).toBe(5);
    expect(tomorrow.warnings[0]).toMatchObject({ level: 2, type: 'Wind', title: 'Yellow wind warning' });
  });

  it('handles an alert without info', () => {
    expect(
      parseCap('<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>x</identifier></alert>').warnings,
    ).toEqual([]);
  });
});

describe('observations parser', () => {
  it('reads stations, trims values and treats humidity 0 as missing', () => {
    const obs = parseObservations(fixture('obs'));
    expect(obs.stations.length).toBeGreaterThan(50);
    const bosiljevo = obs.stations.find(s => s.name === 'Bosiljevo');
    expect(bosiljevo?.humidity).toBeNull();
    expect(bosiljevo?.temp).toBe(-0.9);
  });
  it('keeps the observed weather symbol of staffed stations only', () => {
    const obs = parseObservations(fixture('obs'));
    expect(obs.stations.find(s => s.name === 'RC Bilogora')?.symbol).toBe('1n');
    expect(obs.stations.find(s => s.name === 'Bosiljevo')?.symbol).toBeNull();
    expect(obs.stations.filter(s => s.symbol).length).toBe(39);
  });
});

describe('own station', () => {
  const obs = parseObservations(fixture('obs'));
  it('normalises station names', () => {
    expect(stationKey('RC Gradište (kod Županje)')).toBe('gradiste');
    expect(stationKey('Split-Marjan-Marjan')).toBe('split-marjan');
    expect(stationKey('Mali Lošinj - Ćunski')).toBe('mali-losinj-cunski');
    expect(stationKey('ZAGREB-MAKSIMIR')).toBe(stationKey('Zagreb-Maksimir'));
  });
  it('matches by name or alias, never by distance', () => {
    expect(ownStation(obs, 'ZAGREB-MAKSIMIR')).toMatchObject({ station: 'Zagreb-Maksimir', t: obs.t });
    expect(ownStation(obs, 'BILOGORA')).toMatchObject({ station: 'RC Bilogora', symbol: '1n' });
    expect(ownStation(obs, 'SPLIT')?.station).toBe('Split-Marjan');
    expect(ownStation(obs, 'ZRAČNA LUKA ZAGREB')?.station).toBe('Zagreb-aerodrom');
    expect(ownStation(obs, 'BOSILJEVO')).toMatchObject({ temp: -0.9, symbol: null });
    // RC Osijek-Čepin is 12 km away in another town
    expect(ownStation(obs, 'OSIJEK')).toBeUndefined();
    expect(ownStation(obs, 'SAMOBOR')).toBeUndefined();
    expect(ownStation(null, 'SPLIT')).toBeUndefined();
  });
  it('covers the 53 locations with a station of their own', () => {
    const own = locations.map(l => ownStation(obs, l.code)).filter(Boolean);
    expect(own).toHaveLength(53);
    expect(own.filter(o => o?.symbol)).toHaveLength(37);
  });
});

const step = (hour: number, symbol: string, pop = 0, temp = 5, mm = 0): Step => [
  zagrebToUtc(2026, 12, 29, hour),
  temp,
  symbol,
  'C0',
  mm,
  pop,
];

describe('days', () => {
  it('ignores one wet hour below 30 % but not a rainy afternoon', () => {
    const sunny = [7, 8, 9, 10, 11, 12, 13, 14].map(h => step(h, '1'));
    expect(daySymbol([...sunny, step(15, '12', 20)])).toBe('1');
    expect(daySymbol([...sunny, step(15, '12', 60), step(16, '27', 70)])).toBe('12');
  });

  it('picks the most severe wet step, and the more severe group on a tie', () => {
    expect(daySymbol([step(10, '27', 60), step(11, '30', 40)])).toBe('30');
    expect(daySymbol([step(10, '1'), step(11, '6')])).toBe('6');
  });

  it('uses night steps when the day has no daytime steps, without the n suffix', () => {
    expect(daySymbol([step(21, '1n'), step(22, '1n')])).toBe('1');
  });

  it('summarises lo, hi, pop and rain per local date', () => {
    const [day] = buildDays([step(8, '1', 10, -2, 0.2), step(14, '1', 40, 6, 1.1), step(23, '1n', 0, 1, 0)]);
    expect(day).toEqual({ date: '2026-12-29', lo: -2, hi: 6, pop: 40, mm: 1.3, symbol: '1' });
  });
});

describe('current conditions', () => {
  const obs = {
    t: 1,
    stations: [
      {
        name: 'Near but empty',
        lat: 45.0,
        lon: 16.0,
        temp: 1,
        windDir: null,
        wind: null,
        humidity: null,
        symbol: null,
      },
      { name: 'A', lat: 45.1, lon: 16.0, temp: 2, windDir: 'NE', wind: 3, humidity: 80, symbol: null },
      { name: 'Far', lat: 46.5, lon: 16.0, temp: 3, windDir: 'S', wind: 1, humidity: 70, symbol: null },
    ],
  };
  it('takes the nearest station with data within 50 km', () => {
    expect(buildCurrent(obs, 45.0, 16.0)).toMatchObject({ station: 'A', km: 11.1, wind: 3, humidity: 80 });
    expect(buildCurrent(obs, 43.0, 16.0)).toBeNull();
  });
});

describe('warnings', () => {
  const w = (area: string, expires: number, level: 2 | 3 | 4 = 2): Warning => ({
    area,
    level,
    type: 'Wind',
    title: 't',
    onset: 0,
    expires,
  });
  it('merges, de-duplicates, drops expired and sea areas', () => {
    const merged = mergeWarnings(
      [
        [w('HR017', 100), w('HR801', 100)],
        [w('HR017', 100), w('HR018', 50)],
      ],
      60,
    );
    expect(merged).toEqual([w('HR017', 100)]);
  });
});

describe('output', () => {
  const caps = ['cap0', 'cap1', 'cap2'].map(k => parseCap(fixture(k)));
  const obs = parseObservations(fixture('obs'));
  const now = forecast.issued;
  const bundle = parseBundle(readFixture(fixtures, 'air', 'json'));
  // The air fixture was captured on another day: read it at its own time
  const air = bundle ? readBundle(bundle, newestTime(bundle) ?? 0) : [];
  const build = () => buildOutput({ forecast, caps, obs, air }, locations, now, {});

  it('writes one small file per location plus warnings and status', () => {
    const { output, missing } = build();
    expect(missing).toEqual([]);
    expect(output.size).toBe(325);
    for (const [path, value] of output) {
      if (!path.startsWith('loc/')) continue;
      const json = JSON.stringify(value);
      expect(json.length).toBeLessThanOrEqual(7 * 1024);
      expect(json).not.toContain('generatedAt');
    }
  });

  it('gives a location only the warnings of its county', () => {
    const split = build().output.get('loc/split.json') as LocationFile;
    expect(split.warnings.length).toBeGreaterThan(0);
    expect(split.warnings.every(x => x.area === 'HR027')).toBe(true);
    expect(split.now?.station).toMatch(/^Split/);
  });
  it('adds the own station only where there is one', () => {
    const maksimir = build().output.get('loc/zagreb-maksimir.json') as LocationFile;
    expect(maksimir.own).toMatchObject({ station: 'Zagreb-Maksimir', t: obs.t });
    expect((build().output.get('loc/samobor.json') as LocationFile).own).toBeUndefined();
  });

  it('adds the nearby air-quality stations, a background station first', () => {
    const zagreb = build().output.get('loc/zagreb-gric.json') as LocationFile;
    expect(zagreb.air?.length).toBeGreaterThan(1);
    expect(zagreb.air?.[0]?.kind).toBe('background');
    const lastovo = build().output.get('loc/lastovo.json') as LocationFile;
    expect(lastovo.air).toEqual([]);
  });

  it('is deterministic', () => {
    const a = JSON.stringify([...build().output].filter(([p]) => p !== 'status.json'));
    const b = JSON.stringify([...build().output].filter(([p]) => p !== 'status.json'));
    expect(a).toBe(b);
  });
});
