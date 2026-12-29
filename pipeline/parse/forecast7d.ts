// 7d_graf_i_simboli.xml (meteo-data.md §5.17), parsed as a stream: 6.6 MB, ~33k steps.
import { SaxesParser } from 'saxes';
import type { Step } from '../../shared/types.ts';
import { parseDmy, zagrebToUtc } from '../../shared/zagreb-time.ts';

export interface Forecast7d {
  /** Model run hour, UTC */
  runHour: number;
  /** "Zadnja izmjena dd.mm.yyyy. u HH:MM." as epoch s */
  issued: number;
  steps: Map<string, Step[]>;
}

interface RawStep {
  datum: string;
  sat: string;
  leadtime: string;
  fields: Record<string, string>;
}

export function parseIssued(text: string): number | null {
  const m = text.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\.?\s*u\s*(\d{1,2}):(\d{2})/);
  return m ? zagrebToUtc(Number(m[3]), Number(m[2]), Number(m[1]), Number(m[4]), Number(m[5])) : null;
}

/**
 * Step times: the first step's local date + hour converted once, then leadtime differences,
 * so a DST change can't duplicate or skip an hour.
 */
export function toSteps(raw: RawStep[], code: string): Step[] {
  const first = raw[0];
  if (!first) return [];
  const dmy = parseDmy(first.datum);
  const lead0 = Number(first.leadtime);
  if (!dmy || !Number.isFinite(lead0)) throw new Error(`7d: bad first step for ${code}`);
  const t0 = zagrebToUtc(dmy[0], dmy[1], dmy[2], Number(first.sat));

  const steps: Step[] = [];
  for (const r of raw) {
    const lead = Number(r.leadtime);
    const temp = Number.parseFloat(r.fields.t_2m ?? '');
    if (!Number.isFinite(lead) || !Number.isFinite(temp)) continue;
    const mm = Number.parseFloat(r.fields.oborina ?? '');
    const pop = Number.parseInt(r.fields.vjerojatnost ?? '', 10);
    steps.push([
      t0 + (lead - lead0) * 3600,
      temp,
      r.fields.simbol || '-',
      r.fields.vjetar || 'C0',
      Number.isFinite(mm) ? mm : 0,
      Number.isFinite(pop) ? pop : 0,
    ]);
  }
  return steps;
}

export function parseForecast7d(xml: string): Forecast7d {
  const parser = new SaxesParser({ xmlns: false });
  const steps = new Map<string, Step[]>();
  let runHour = Number.NaN;
  let issuedText = '';
  let code: string | null = null;
  let raw: RawStep[] = [];
  let step: RawStep | null = null;
  let field: string | null = null;
  let text = '';

  parser.on('opentag', tag => {
    const a = tag.attributes as Record<string, string>;
    if (tag.name === 'izmjena') {
      runHour = Number(a.run);
      field = 'izmjena';
    } else if (tag.name === 'grad') {
      code = (a.code ?? a.ime ?? '').trim();
      raw = [];
    } else if (tag.name === 'dan') {
      step = { datum: a.datum ?? '', sat: a.sat ?? '', leadtime: a.leadtime ?? '', fields: {} };
    } else if (step) {
      field = tag.name;
    }
    text = '';
  });
  parser.on('text', t => {
    if (field) text += t;
  });
  parser.on('closetag', tag => {
    if (tag.name === 'izmjena') {
      issuedText = text;
    } else if (tag.name === 'dan' && step) {
      raw.push(step);
      step = null;
    } else if (tag.name === 'grad' && code) {
      steps.set(code, toSteps(raw, code));
      code = null;
    } else if (step && field === tag.name) {
      step.fields[field] = text.trim();
    }
    field = null;
    text = '';
  });
  parser.write(xml).close();

  const issued = parseIssued(issuedText);
  if (!Number.isFinite(runHour) || issued === null) throw new Error('7d: missing <izmjena> run or issue time');
  if (steps.size === 0) throw new Error('7d: no <grad> elements');
  return { runHour, issued, steps };
}
