import { describe, expect, it } from 'vitest';
import { aqiFraction, aqiLevel, o3HourIndex, subIndex, UG_TO_PPB } from './aqi.ts';

describe('US AQI sub-indices', () => {
  it.each([
    ['pm25', 41.257, 115],
    ['pm25', 9.05, 50],
    ['pm25', 9.1, 51],
    ['pm25', 35.4, 100],
    ['pm25', 35.5, 101],
    ['pm25', 400, 500],
    ['pm25', -3, 0],
    ['pm10', 57.642, 52],
    ['pm10', 54.9, 50],
    ['pm10', 55, 51],
    ['no2', 57, 27],
    ['o3', 52, 24],
    ['so2', 5.7, 3],
  ] as const)('%s %f µg/m³ → %i', (p, ug, aqi) => {
    expect(subIndex(p, ug)).toBe(aqi);
  });

  it('converts at 20 °C', () => {
    expect(1 / UG_TO_PPB.no2).toBeCloseTo(1.91, 2);
    expect(1 / UG_TO_PPB.o3).toBeCloseTo(2.0, 2);
    expect(1 / UG_TO_PPB.so2).toBeCloseTo(2.66, 2);
  });

  it('only defines the 1 h ozone index from 0.125 ppm', () => {
    expect(o3HourIndex(240)).toBeNull(); // 0.120 ppm
    expect(o3HourIndex(250)).toBe(101); // 0.125 ppm
  });
});

describe('categories', () => {
  it.each([
    [0, 0],
    [50, 0],
    [51, 1],
    [150, 2],
    [151, 3],
    [300, 4],
    [301, 5],
    [500, 5],
  ])('AQI %i is level %i', (aqi, level) => {
    expect(aqiLevel(aqi)).toBe(level);
  });

  it('gives each category an equal sixth of the scale', () => {
    expect(aqiFraction(0)).toBe(0);
    expect(aqiFraction(50)).toBeCloseTo(1 / 6);
    expect(aqiFraction(100)).toBeCloseTo(2 / 6);
    expect(aqiFraction(250)).toBeCloseTo(4.5 / 6);
    expect(aqiFraction(500)).toBe(1);
    expect(aqiFraction(900)).toBe(1);
  });
});
