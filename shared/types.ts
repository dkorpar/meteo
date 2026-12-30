// JSON formats written by the pipeline and read by the app (design §4.6).

/** [utc epoch s, °C, DHMZ symbol, wind e.g. "NW2", mm, probability %] */
export type Step = [t: number, temp: number, symbol: string, wind: string, mm: number, pop: number];

export interface Day {
  /** Zagreb local date, e.g. 2026-12-29 */
  date: string;
  lo: number;
  hi: number;
  pop: number;
  mm: number;
  /** Representative DHMZ symbol, day variant */
  symbol: string;
}

export interface Current {
  station: string;
  km: number;
  /** Observation time, utc epoch s */
  t: number;
  temp: number | null;
  /** N NE E SE S SW W NW, or C for calm */
  windDir: string | null;
  /** m/s */
  wind: number | null;
  humidity: number | null;
}

/** The location's own hrvatska_n station (same name or alias), never the nearest one */
export interface Own {
  station: string;
  /** Observation time, utc epoch s */
  t: number;
  temp: number | null;
  /** DHMZ symbol of the observed weather (staffed stations only) */
  symbol: string | null;
}

export type WarningLevel = 2 | 3 | 4;

export interface Warning {
  /** CAP EMMA_ID, e.g. HR017 */
  area: string;
  level: WarningLevel;
  /** MeteoAlarm awareness type, e.g. "Wind" */
  type: string;
  /** CAP event, e.g. "Yellow wind warning" */
  title: string;
  onset: number;
  expires: number;
}

export type Pollutant = 'pm25' | 'pm10' | 'o3' | 'no2' | 'so2';
export type StationKind = 'background' | 'traffic' | 'industrial';
export type StationArea = 'urban' | 'suburban' | 'rural' | 'regional' | 'rural-near-city';

/** One air-quality station near a location (source: iszz.azo.hr) */
export interface AirStation {
  id: number;
  name: string;
  /** Part of town from pipeline/air/stations.json; missing for new stations or when the name says it */
  district?: string;
  kind: StationKind | null;
  area: StationArea | null;
  network: string;
  km: number;
  /** Reading time (Portal hour), utc epoch s */
  t: number;
  /** US AQI: the highest sub-index */
  aqi: number;
  /** Pollutant that gives the AQI */
  main: Pollutant;
  /** [µg/m³, sub-index]; missing = not measured or too old */
  p: Partial<Record<Pollutant, [conc: number, aqi: number]>>;
}

export interface LocationFile {
  v: 1;
  code: string;
  run: { hour: number; issued: number };
  steps: Step[];
  days: Day[];
  now: Current | null;
  warnings: Warning[];
  /** Primary station first; optional because files cached before air quality lack it */
  air?: AirStation[];
  /** Only when the location has its own station */
  own?: Own;
}

export interface WarningsFile {
  v: 1;
  warnings: Warning[];
}

export interface SourceStatus {
  version: string | null;
  fetchedAt: number | null;
  stale: boolean;
}

export interface StatusFile {
  v: 1;
  generatedAt: number;
  sources: Record<string, SourceStatus>;
}

/** One entry of static/locations.json */
export interface StaticLocation {
  code: string;
  slug: string;
  name: string;
  /** County display name, e.g. "Splitsko-dalmatinska" */
  county: string;
  /** County EMMA_ID */
  area: string;
  lat: number;
  lon: number;
}

export interface County {
  emma: string;
  name: string;
  d: string;
}

export interface CountyMap {
  width: number;
  height: number;
  counties: County[];
}
