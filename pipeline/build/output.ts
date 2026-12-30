// Turn parsed feeds into the files the app downloads (Requirement 2, 3).
import type {
  LocationFile,
  SourceStatus,
  StaticLocation,
  StatusFile,
  Warning,
  WarningsFile,
} from '../../shared/types.ts';
import type { StationReading } from '../air/parse.ts';
import type { CapFile } from '../parse/cap.ts';
import type { Forecast7d } from '../parse/forecast7d.ts';
import type { Observations } from '../parse/observations.ts';
import { airFor } from './air.ts';
import { buildCurrent } from './current.ts';
import { buildDays } from './days.ts';
import { ownStation } from './own.ts';
import { mergeWarnings } from './warnings.ts';
import type { Output } from './write.ts';

export interface Inputs {
  forecast: Forecast7d;
  caps: (CapFile | null)[];
  obs: Observations | null;
  /** Air-quality stations with a current reading */
  air: StationReading[];
}

export function buildOutput(
  inputs: Inputs,
  locations: StaticLocation[],
  now: number,
  sources: Record<string, SourceStatus>,
): { output: Output; missing: string[] } {
  const output: Output = new Map();
  const missing: string[] = [];
  const warnings = mergeWarnings(
    inputs.caps.map(c => c?.warnings ?? []),
    now,
  );
  const byArea = Map.groupBy(warnings, w => w.area);

  for (const loc of locations) {
    const steps = inputs.forecast.steps.get(loc.code);
    if (!steps?.length) {
      missing.push(loc.code);
      continue;
    }
    const file: LocationFile = {
      v: 1,
      code: loc.code,
      run: { hour: inputs.forecast.runHour, issued: inputs.forecast.issued },
      steps,
      days: buildDays(steps),
      now: buildCurrent(inputs.obs, loc.lat, loc.lon),
      warnings: byArea.get(loc.area) ?? ([] as Warning[]),
      air: airFor(inputs.air, loc.lat, loc.lon),
    };
    const own = ownStation(inputs.obs, loc.code);
    if (own) file.own = own;
    output.set(`loc/${loc.slug}.json`, file);
  }

  output.set('warnings.json', { v: 1, warnings } satisfies WarningsFile);
  output.set('status.json', { v: 1, generatedAt: now, sources } satisfies StatusFile);
  return { output, missing };
}

/** Move every timestamp by `delta` seconds, so old fixtures look current in dev. */
export function shiftInputs(inputs: Inputs, delta: number): Inputs {
  const steps = new Map(
    [...inputs.forecast.steps].map(([code, list]) => [
      code,
      list.map(s => [s[0] + delta, s[1], s[2], s[3], s[4], s[5]] as typeof s),
    ]),
  );
  return {
    forecast: { ...inputs.forecast, issued: inputs.forecast.issued + delta, steps },
    caps: inputs.caps.map(
      c => c && { ...c, warnings: c.warnings.map(w => ({ ...w, onset: w.onset + delta, expires: w.expires + delta })) },
    ),
    obs: inputs.obs && { ...inputs.obs, t: inputs.obs.t + delta },
    // Air readings are shifted separately, to the last full hour (pipeline/main.ts)
    air: inputs.air,
  };
}
