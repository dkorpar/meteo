// Air-quality presentation: categories, colours, texts (air-quality design §4.4, §5.5).
import { aqiLevel } from '../../../shared/aqi.ts';
import type { AirStation, LocationFile, Pollutant, StationArea, StationKind } from '../../../shared/types.ts';

export interface Category {
  name: string;
  /** Fits a ring label */
  short: string;
  /** IQAir legend colours (sampled from a screenshot) */
  colour: string;
  ink: string;
  note: string;
}

const INK = '#1B1A1F';

export const CATEGORIES: Category[] = [
  { name: 'Good', short: 'Good', colour: '#9CD84E', ink: INK, note: 'Air quality is good. Enjoy being outside.' },
  {
    name: 'Moderate',
    short: 'Moderate',
    colour: '#FACF39',
    ink: INK,
    note: 'Acceptable. Unusually sensitive people should take it easy outdoors.',
  },
  {
    name: 'Unhealthy for sensitive groups',
    short: 'Sensitive groups',
    colour: '#F99049',
    ink: INK,
    note: 'People with heart or lung disease, children and older adults should limit long outdoor exertion.',
  },
  {
    name: 'Unhealthy',
    short: 'Unhealthy',
    colour: '#F65E5F',
    ink: INK,
    note: 'Everyone should cut down long or heavy outdoor exertion; sensitive groups should avoid it.',
  },
  {
    name: 'Very unhealthy',
    short: 'Very unhealthy',
    colour: '#A070B6',
    ink: INK,
    note: 'Avoid long or heavy outdoor exertion. Sensitive groups should stay indoors.',
  },
  {
    name: 'Hazardous',
    short: 'Hazardous',
    colour: '#A06A7B',
    ink: INK,
    note: 'Health alert: everyone should avoid outdoor activity.',
  },
];

export const categoryOf = (aqi: number) => CATEGORIES[aqiLevel(aqi)] as Category;

export const POLLUTANTS: { key: Pollutant; label: string; name: string }[] = [
  { key: 'pm25', label: 'PM2.5', name: 'Fine particles' },
  { key: 'pm10', label: 'PM10', name: 'Coarse particles' },
  { key: 'o3', label: 'O₃', name: 'Ozone' },
  { key: 'no2', label: 'NO₂', name: 'Nitrogen dioxide' },
  { key: 'so2', label: 'SO₂', name: 'Sulphur dioxide' },
];

export const pollutantLabel = (p: Pollutant) => POLLUTANTS.find(x => x.key === p)?.label ?? p;

const KIND: Record<StationKind, string> = { background: 'Background', traffic: 'Traffic', industrial: 'Industrial' };
const AREA: Record<StationArea, string> = {
  urban: 'urban',
  suburban: 'suburban',
  rural: 'rural',
  regional: 'regional',
  'rural-near-city': 'rural near a town',
};

/** Why readings differ, per kind (shown only for the kinds present) */
export const KIND_WHY: { kind: StationKind | null; text: string }[] = [
  {
    kind: 'background',
    text: 'Background stations measure the general air of the area, away from any single source. The card uses one of these when it can.',
  },
  {
    kind: 'traffic',
    text: 'Traffic stations sit next to a busy road, so they usually read higher than the area as a whole.',
  },
  {
    kind: 'industrial',
    text: "Industrial stations sit near a plant, port or landfill and show that site's local effect.",
  },
  { kind: null, text: 'Stations without a type were not classified by their network.' },
];

/** "Zagreb-1 · Trnje"; just the name for a station the pipeline has no district for */
export const stationTitle = (s: AirStation) => (s.district ? `${s.name} · ${s.district}` : s.name);

/** "Traffic · urban · 1.4 km" */
export function stationLine(s: AirStation): string {
  return [s.kind ? KIND[s.kind] : 'Type not given', s.area ? AREA[s.area] : null, `${s.km} km`]
    .filter(Boolean)
    .join(' · ');
}

/** "41", "5.7" */
export const concLabel = (ug: number) => (ug < 10 ? String(Math.round(ug * 10) / 10) : String(Math.round(ug)));

export const AIR_MAX_AGE = 6 * 3600;

/** The station on the card, or null without a recent reading */
export function primaryAir(file: LocationFile, now: number): AirStation | null {
  const s = file.air?.[0];
  return s && now - s.t <= AIR_MAX_AGE ? s : null;
}

/** Why readings differ, for the station kinds in `list` */
export function kindNotes(list: AirStation[]): string[] {
  const kinds = new Set(list.map(s => s.kind));
  return KIND_WHY.flatMap(k => (kinds.has(k.kind) ? [k.text] : []));
}
