import type { Warning } from '../../shared/types.ts';

/** Counties only (HR011–HR031); sea areas HR801–HR806 are out of scope for now. */
const isCounty = (area: string) => /^HR0\d\d$/.test(area);

/** Merge the three CAP files, drop expired and duplicate warnings, most severe first per onset. */
export function mergeWarnings(lists: Warning[][], now: number): Warning[] {
  const seen = new Set<string>();
  const out: Warning[] = [];
  for (const w of lists.flat()) {
    if (!isCounty(w.area) || w.expires <= now) continue;
    const key = `${w.area}|${w.type}|${w.level}|${w.onset}|${w.expires}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
  }
  return out.sort((a, b) => a.onset - b.onset || b.level - a.level || a.area.localeCompare(b.area));
}
