// DHMZ weather symbols (meteo-data.md §6.1) grouped for icons and backgrounds.

export type Group = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'sleet' | 'snow' | 'storm';

const GROUP_CODES: Record<Group, number[]> = {
  clear: [1],
  partly: [2, 3],
  cloudy: [4, 5, 6],
  fog: [7, 8, 9, 10, 11],
  rain: [12, 13, 14, 26, 27, 28, 39, 42],
  sleet: [19, 20, 21, 33, 34, 35],
  snow: [22, 23, 24, 36, 37, 38, 40, 41],
  storm: [15, 16, 17, 18, 25, 29, 30, 31, 32],
};

/** Higher = more severe; used to pick a representative symbol for a day. */
export const SEVERITY: Record<Group, number> = {
  clear: 0,
  partly: 1,
  cloudy: 2,
  fog: 3,
  rain: 4,
  sleet: 5,
  snow: 6,
  storm: 7,
};

const BY_CODE = new Map<number, Group>(
  (Object.entries(GROUP_CODES) as [Group, number[]][]).flatMap(([group, codes]) => codes.map(c => [c, group] as const)),
);

/** "4n" -> cloudy. Unknown codes and "-" count as cloudy. */
export function groupOf(symbol: string): Group {
  return BY_CODE.get(Number.parseInt(symbol, 10)) ?? 'cloudy';
}

export function isNight(symbol: string): boolean {
  return symbol.trim().endsWith('n');
}

export function isWet(group: Group): boolean {
  return group === 'rain' || group === 'sleet' || group === 'snow' || group === 'storm';
}

/** "4n" -> "4" */
export function dayVariant(symbol: string): string {
  return symbol.trim().replace(/n$/, '');
}
