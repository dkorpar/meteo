// All DHMZ times and all times shown in the app are Europe/Zagreb local time.

export const ZAGREB = 'Europe/Zagreb';

export interface ZagrebParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Sunday */
  weekday: number;
}

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: ZAGREB,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  weekday: 'short',
  hourCycle: 'h23',
});

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Local Zagreb calendar parts of a UTC epoch-second timestamp. */
export function zagrebParts(t: number): ZagrebParts {
  const p: Record<string, string> = {};
  for (const { type, value } of partsFormat.formatToParts(t * 1000)) p[type] = value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    weekday: WEEKDAYS.indexOf(p.weekday ?? ''),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-29" */
export function zagrebDate(t: number): string {
  const p = zagrebParts(t);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/**
 * Zagreb local time -> UTC epoch seconds. Tries both offsets (CET +1, CEST +2) and keeps the one
 * that round-trips. A time inside the spring-forward gap falls back to the CET reading.
 */
export function zagrebToUtc(year: number, month: number, day: number, hour: number, minute = 0): number {
  for (const offset of [1, 2]) {
    const t = Date.UTC(year, month - 1, day, hour - offset, minute) / 1000;
    const p = zagrebParts(t);
    if (p.day === day && p.hour === hour && p.minute === minute) return t;
  }
  return Date.UTC(year, month - 1, day, hour - 1, minute) / 1000;
}

/** "2026-12-29" -> UTC epoch seconds of local midnight */
export function dayStart(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return zagrebToUtc(y ?? 1970, m ?? 1, d ?? 1, 0);
}

/** "2026-12-29", 1 -> "2026-12-30" */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** "29.12.2026" or "29.12.2026." -> [2026, 12, 29] */
export function parseDmy(text: string): [number, number, number] | null {
  const m = text.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?$/);
  return m ? [Number(m[3]), Number(m[2]), Number(m[1])] : null;
}
