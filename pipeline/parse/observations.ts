// hrvatska_n.xml current weather (meteo-data.md §5.1).
import { parseDmy, zagrebToUtc } from '../../shared/zagreb-time.ts';
import { child, children, num, parseXml, textOf } from './xml.ts';

export interface Station {
  name: string;
  lat: number;
  lon: number;
  temp: number | null;
  windDir: string | null;
  wind: number | null;
  humidity: number | null;
  /** DHMZ symbol of the observed weather; only staffed stations report it */
  symbol: string | null;
}

export interface Observations {
  /** Observation time, epoch s */
  t: number;
  stations: Station[];
}

const WIND_DIRS = new Set(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'C']);

export function parseObservations(xml: string): Observations {
  const root = parseXml(xml);
  const dt = child(root, 'DatumTermin');
  const dmy = parseDmy(textOf(dt, 'Datum'));
  const hour = num(textOf(dt, 'Termin'));
  if (!dmy || hour === null) throw new Error('hrvatska_n: missing DatumTermin');

  const stations: Station[] = [];
  for (const g of children(root, 'Grad')) {
    const lat = num(textOf(g, 'Lat'));
    const lon = num(textOf(g, 'Lon'));
    if (lat === null || lon === null) continue;
    const data = child(g, 'Podatci');
    const dir = textOf(data, 'VjetarSmjer');
    const humidity = num(textOf(data, 'Vlaga'));
    const windDir = WIND_DIRS.has(dir) ? dir : null;
    const symbol = textOf(data, 'VrijemeZnak');
    stations.push({
      name: textOf(g, 'GradIme'),
      lat,
      lon,
      temp: num(textOf(data, 'Temp')),
      windDir,
      wind: windDir === 'C' ? 0 : windDir ? num(textOf(data, 'VjetarBrzina')) : null,
      // DHMZ writes 0 where its website shows "-"
      humidity: humidity ? humidity : null,
      // Same codes as the 7d feed, e.g. "3" or "1n"
      symbol: /^\d{1,2}n?$/.test(symbol) ? symbol : null,
    });
  }
  return { t: zagrebToUtc(dmy[0], dmy[1], dmy[2], hour), stations };
}
