import type { Current } from '../../shared/types.ts';
import type { Observations } from '../parse/observations.ts';

const MAX_KM = 50;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/** Nearest station with wind or humidity, within 50 km. */
export function buildCurrent(obs: Observations | null, lat: number, lon: number): Current | null {
  if (!obs) return null;
  let best: Current | null = null;
  for (const s of obs.stations) {
    if (s.wind === null && s.humidity === null) continue;
    const km = haversineKm(lat, lon, s.lat, s.lon);
    if (km > MAX_KM || (best && km >= best.km)) continue;
    best = {
      station: s.name,
      km: Math.round(km * 10) / 10,
      t: obs.t,
      temp: s.temp,
      windDir: s.wind === null ? null : s.windDir,
      wind: s.wind,
      humidity: s.humidity,
    };
  }
  return best;
}
