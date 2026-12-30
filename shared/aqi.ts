// US EPA Air Quality Index (2024 PM2.5 breakpoints), design §4 of the air-quality spec.
import type { Pollutant } from './types.ts';

/** [C_lo, C_hi, I_lo, I_hi] */
type Band = [number, number, number, number];

// PM in µg/m³ (24 h), O₃ in ppm (8 h / 1 h), NO₂ and SO₂ in ppb (1 h)
const PM25: Band[] = [
  [0, 9.0, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
  [225.5, 325.4, 301, 500],
];
const PM10: Band[] = [
  [0, 54, 0, 50],
  [55, 154, 51, 100],
  [155, 254, 101, 150],
  [255, 354, 151, 200],
  [355, 424, 201, 300],
  [425, 604, 301, 500],
];
const O3_8H: Band[] = [
  [0, 0.054, 0, 50],
  [0.055, 0.07, 51, 100],
  [0.071, 0.085, 101, 150],
  [0.086, 0.105, 151, 200],
  [0.106, 0.2, 201, 300],
];
const O3_1H: Band[] = [
  [0.125, 0.164, 101, 150],
  [0.165, 0.204, 151, 200],
  [0.205, 0.404, 201, 300],
  [0.405, 0.604, 301, 500],
];
const NO2: Band[] = [
  [0, 53, 0, 50],
  [54, 100, 51, 100],
  [101, 360, 101, 150],
  [361, 649, 151, 200],
  [650, 1249, 201, 300],
  [1250, 2049, 301, 500],
];
// Above 304 ppb EPA uses the 24 h mean; the hourly value is used instead (never seen in Croatia)
const SO2: Band[] = [
  [0, 35, 0, 50],
  [36, 75, 51, 100],
  [76, 185, 101, 150],
  [186, 304, 151, 200],
  [305, 604, 201, 300],
  [605, 1004, 301, 500],
];

/** µg/m³ → ppb at 20 °C and 101.325 kPa (EU reference conditions), molar volume 24.055 L */
export const UG_TO_PPB = { no2: 24.055 / 46.0055, o3: 24.055 / 47.998, so2: 24.055 / 64.066 } as const;

const trunc = (x: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.floor(x * f + 1e-9) / f;
};

function lookup(c: number, bands: Band[]): number {
  for (const [cLo, cHi, iLo, iHi] of bands) {
    if (c <= cHi) return Math.round(((iHi - iLo) / (cHi - cLo)) * (Math.max(c, cLo) - cLo) + iLo);
  }
  return 500;
}

/** Sub-index of one pollutant from µg/m³ (PM: 24 h mean, O₃: 8 h mean, NO₂/SO₂: 1 h value). */
export function subIndex(p: Pollutant, ug: number): number {
  const c = Math.max(0, ug);
  switch (p) {
    case 'pm25':
      return lookup(trunc(c, 1), PM25);
    case 'pm10':
      return lookup(trunc(c, 0), PM10);
    case 'o3':
      return lookup(trunc((c * UG_TO_PPB.o3) / 1000, 3), O3_8H);
    case 'no2':
      return lookup(trunc(c * UG_TO_PPB.no2, 0), NO2);
    case 'so2':
      return lookup(trunc(c * UG_TO_PPB.so2, 0), SO2);
  }
}

/** 1 h ozone sub-index; only defined from 0.125 ppm, otherwise null. */
export function o3HourIndex(ug: number): number | null {
  const ppm = trunc((Math.max(0, ug) * UG_TO_PPB.o3) / 1000, 3);
  return ppm < 0.125 ? null : lookup(ppm, O3_1H);
}

const EDGES = [0, 50, 100, 150, 200, 300, 500];

/** Category 0 (Good) … 5 (Hazardous) */
export function aqiLevel(aqi: number): number {
  const i = EDGES.findIndex((edge, k) => k > 0 && aqi <= edge);
  return i === -1 ? 5 : i - 1;
}

/** Position 0…1 on a scale where each category takes an equal sixth (gauge and rings). */
export function aqiFraction(aqi: number): number {
  const level = aqiLevel(aqi);
  const lo = EDGES[level] as number;
  const hi = EDGES[level + 1] as number;
  return Math.min(1, Math.max(0, (level + (Math.min(aqi, hi) - lo) / (hi - lo)) / 6));
}
