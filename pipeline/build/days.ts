// Daily summaries per Zagreb local date (design §4.4).
import { dayVariant, type Group, groupOf, isWet, SEVERITY } from '../../shared/symbols.ts';
import type { Day, Step } from '../../shared/types.ts';
import { zagrebDate, zagrebParts } from '../../shared/zagreb-time.ts';

const WET_POP = 30;

/**
 * Representative symbol: the most severe wet step (pop >= 30 %) between 07:00 and 19:00,
 * else the most frequent group there (ties go to the more severe one).
 */
export function daySymbol(steps: Step[]): string {
  const daytime = steps.filter(s => {
    const h = zagrebParts(s[0]).hour;
    return h >= 7 && h <= 19;
  });
  const pool = daytime.length ? daytime : steps;

  const wet = pool.filter(s => isWet(groupOf(s[2])) && s[5] >= WET_POP);
  if (wet.length) {
    const worst = wet.reduce((a, b) => (SEVERITY[groupOf(b[2])] > SEVERITY[groupOf(a[2])] ? b : a));
    return dayVariant(worst[2]);
  }

  const counts = new Map<Group, { n: number; symbol: string }>();
  for (const s of pool) {
    const g = groupOf(s[2]);
    const entry = counts.get(g);
    if (entry) entry.n++;
    else counts.set(g, { n: 1, symbol: s[2] });
  }
  let best: [Group, { n: number; symbol: string }] | null = null;
  for (const entry of counts) {
    if (!best || entry[1].n > best[1].n || (entry[1].n === best[1].n && SEVERITY[entry[0]] > SEVERITY[best[0]])) {
      best = entry;
    }
  }
  return best ? dayVariant(best[1].symbol) : '6';
}

export function buildDays(steps: Step[]): Day[] {
  const byDate = new Map<string, Step[]>();
  for (const s of steps) {
    const date = zagrebDate(s[0]);
    const list = byDate.get(date);
    if (list) list.push(s);
    else byDate.set(date, [s]);
  }
  return [...byDate].map(([date, list]) => ({
    date,
    lo: Math.min(...list.map(s => s[1])),
    hi: Math.max(...list.map(s => s[1])),
    pop: Math.max(...list.map(s => s[5])),
    mm: Math.round(list.reduce((sum, s) => sum + s[4], 0) * 10) / 10,
    symbol: daySymbol(list),
  }));
}
