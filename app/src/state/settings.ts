import type { ClockFormat, Unit } from '../lib/format.ts';
import { createStore, readJson, writeJson } from './store.ts';

export interface Settings {
  unit: Unit;
  clock: ClockFormat;
}

const KEY = 'meteo.settings';
const defaults: Settings = { unit: 'C', clock: '24' };

export const settings = createStore<Settings>({ ...defaults, ...readJson<Partial<Settings>>(KEY, {}) });

export function updateSettings(patch: Partial<Settings>): void {
  settings.set(prev => ({ ...prev, ...patch }));
  writeJson(KEY, settings.get());
}
