import { createStore, readJson, writeJson } from './store.ts';

export interface Settings {
  unit: 'C' | 'F';
  clock: '24' | '12';
}

const KEY = 'meteo.settings';
const defaults: Settings = { unit: 'C', clock: '24' };

export const settings = createStore<Settings>({ ...defaults, ...readJson<Partial<Settings>>(KEY, {}) });

export function updateSettings(patch: Partial<Settings>): void {
  settings.set(prev => ({ ...prev, ...patch }));
  writeJson(KEY, settings.get());
}
