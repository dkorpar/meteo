import type { Current } from '../../../shared/types.ts';
import { addDays, zagrebDate, zagrebParts } from '../../../shared/zagreb-time.ts';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export type Unit = 'C' | 'F';
export type ClockFormat = '24' | '12';

export function temp(celsius: number, unit: Unit): number {
  return Math.round(unit === 'F' ? (celsius * 9) / 5 + 32 : celsius);
}

export const deg = (celsius: number, unit: Unit) => `${temp(celsius, unit)}°`;

const pad = (n: number) => String(n).padStart(2, '0');

/** Hourly strip: "14" or "2 PM" */
export function hourLabel(t: number, clock: ClockFormat): string {
  const { hour } = zagrebParts(t);
  return clock === '24' ? pad(hour) : `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "14:30" or "2:30 PM" */
export function timeLabel(t: number, clock: ClockFormat): string {
  const { hour, minute } = zagrebParts(t);
  return clock === '24'
    ? `${pad(hour)}:${pad(minute)}`
    : `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Day drawer: "14:00" or "2 PM" */
export function stepLabel(t: number, clock: ClockFormat): string {
  return clock === '24' ? timeLabel(t, clock) : hourLabel(t, clock);
}

const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/** "Today", "Wed" */
export function dayShort(date: string, today: string): string {
  return date === today ? 'Today' : (WEEKDAYS[weekdayOf(date)] ?? '').slice(0, 3);
}

/** "Today", "Tomorrow", "Wednesday" */
export function dayLong(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return WEEKDAYS[weekdayOf(date)] ?? date;
}

/** "Wednesday 30 December" */
export function dateLong(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[weekdayOf(date)]} ${d} ${MONTHS[(m ?? 1) - 1]}`;
}

/** Time with " tomorrow" / " Thursday" when it is not on `today`. */
function relTime(t: number, today: string, clock: ClockFormat): string {
  const date = zagrebDate(t);
  if (date === today) return timeLabel(t, clock);
  return `${timeLabel(t, clock)} ${date === addDays(today, 1) ? 'tomorrow' : (WEEKDAYS[weekdayOf(date)] ?? '')}`;
}

/** Warning window: "until 23:59", "19:00 to 23:59", "14:00 to 10:00 tomorrow" */
export function windowLabel(
  onset: number,
  expires: number,
  now: number,
  clock: ClockFormat,
  today = zagrebDate(now),
): string {
  // DHMZ ends day-long warnings at 23:59:59
  const end = expires % 60 === 59 ? expires - 59 : expires;
  if (onset <= now) return `until ${relTime(end, today, clock)}`;
  const onsetDay = zagrebDate(onset);
  return `${relTime(onset, today, clock)} to ${relTime(end, onsetDay, clock)}`;
}

/** Stats card: "SE 2 m/s", "Calm", "–" */
export function windText(c: Current | null): string {
  if (!c || c.wind === null) return '–';
  if (c.windDir === 'C' || c.wind === 0) return 'Calm';
  return `${c.windDir ?? ''} ${Math.round(c.wind)} m/s`.trim();
}

/** Footer of an old forecast: "Forecast from 07:30", "Forecast from Mon 07:30" */
export function issuedLabel(issued: number, now: number, clock: ClockFormat): string {
  const date = zagrebDate(issued);
  const today = zagrebDate(now);
  return `Forecast from ${date === today ? '' : `${dayShort(date, today)} `}${timeLabel(issued, clock)}`;
}

/** Air drawer: "Measured at 11:00", "Measured yesterday at 11:00" */
export function measuredLabel(t: number, now: number, clock: ClockFormat): string {
  const time = timeLabel(t, clock);
  return zagrebDate(t) === zagrebDate(now) ? `Measured at ${time}` : `Measured yesterday at ${time}`;
}
