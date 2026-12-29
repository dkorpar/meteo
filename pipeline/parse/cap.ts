// CAP 1.2 warning files (meteo-data.md §5.16).
import type { Warning, WarningLevel } from '../../shared/types.ts';
import { child, children, parseXml, textOf } from './xml.ts';

export interface CapFile {
  identifier: string;
  warnings: Warning[];
}

/** "2026-12-30 19:00:00+01:00" (DHMZ, space) or ISO with "T" -> epoch s */
export function parseCapTime(text: string): number | null {
  const ms = Date.parse(text.trim().replace(' ', 'T'));
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

/** "2; yellow; Moderate" -> 2, "1; Wind" -> "Wind" */
const leadingInt = (value: string) => Number.parseInt(value, 10);
const afterSemicolon = (value: string) => value.split(';')[1]?.trim() ?? '';

export function parseCap(xml: string): CapFile {
  const alert = parseXml(xml);
  if (alert.name !== 'alert') throw new Error(`CAP: unexpected root <${alert.name}>`);
  const warnings: Warning[] = [];

  for (const info of children(alert, 'info')) {
    if (textOf(info, 'language') !== 'en') continue;
    const params = new Map(children(info, 'parameter').map(p => [textOf(p, 'valueName'), textOf(p, 'value')]));
    const level = leadingInt(params.get('awareness_level') ?? '');
    if (level !== 2 && level !== 3 && level !== 4) continue;
    const onset = parseCapTime(textOf(info, 'onset'));
    const expires = parseCapTime(textOf(info, 'expires'));
    if (onset === null || expires === null) throw new Error('CAP: bad onset/expires');

    for (const area of children(info, 'area')) {
      const emma = children(area, 'geocode').find(g => textOf(g, 'valueName') === 'EMMA_ID');
      const id = textOf(emma, 'value');
      if (!id) continue;
      warnings.push({
        area: id,
        level: level as WarningLevel,
        type: afterSemicolon(params.get('awareness_type') ?? '') || 'Weather',
        title: textOf(info, 'event'),
        onset,
        expires,
      });
    }
  }
  return { identifier: child(alert, 'identifier')?.text.trim() ?? '', warnings };
}
