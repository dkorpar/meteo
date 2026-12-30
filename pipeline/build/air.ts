// Air-quality stations per location: candidates within 20 km, primary first (air-quality Req 3, 4).
import type { AirStation } from '../../shared/types.ts';
import type { StationReading } from '../air/parse.ts';
import { haversineKm } from './current.ts';

export const AIR_RADIUS_KM = 20;
const BACKGROUND_KM = 10;
const MAX_STATIONS = 6;

export function airFor(readings: StationReading[], lat: number, lon: number): AirStation[] {
  const near = readings
    .map(r => ({ r, km: haversineKm(lat, lon, r.lat, r.lon) }))
    .filter(c => c.km <= AIR_RADIUS_KM)
    .sort((a, b) => a.km - b.km || a.r.id - b.r.id);
  // The general air most people breathe, not the reading next to a road or a plant
  const primary = near.find(c => c.r.kind === 'background' && c.km <= BACKGROUND_KM) ?? near[0];
  if (!primary) return [];
  return [primary, ...near.filter(c => c !== primary)].slice(0, MAX_STATIONS).map(({ r, km }) => ({
    id: r.id,
    name: r.name,
    ...(r.district ? { district: r.district } : {}),
    kind: r.kind,
    area: r.area,
    network: r.network,
    km: Math.round(km * 10) / 10,
    t: r.t,
    aqi: r.aqi,
    main: r.main,
    p: r.p,
  }));
}
