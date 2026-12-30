// Overlays (panels and sheets). Each open overlay gets a history entry, so Back closes it.
import { createStore } from './store.ts';

export type Layer = 'locations' | 'croatia' | 'day' | 'settings' | 'search' | 'air';

export interface Ui {
  open: Layer[];
  /** Index into the visible days of the selected location */
  day: number;
  /** Index into the air stations of the selected location */
  airStation: number;
  croatiaDay: number;
  croatiaCounty: string | null;
  editing: boolean;
}

export const ui = createStore<Ui>({
  open: [],
  day: 0,
  airStation: 0,
  croatiaDay: 0,
  croatiaCounty: null,
  editing: false,
});

const SHEETS: Layer[] = ['day', 'settings', 'search', 'air'];
let ignorePops = 0;

export const isOpen = (u: Ui, layer: Layer) => u.open.includes(layer);

export function openLayer(layer: Layer, patch: Partial<Ui> = {}): void {
  ui.set(u => {
    // Only one sheet at a time
    const open = SHEETS.includes(layer) ? u.open.filter(l => !SHEETS.includes(l)) : u.open;
    return { ...u, ...patch, open: open.includes(layer) ? open : [...open, layer] };
  });
  history.pushState({ layer }, '');
}

export function closeLayers(...layers: Layer[]): void {
  const u = ui.get();
  const closing = layers.filter(l => u.open.includes(l));
  if (!closing.length) return;
  ui.set({
    ...u,
    open: u.open.filter(l => !closing.includes(l)),
    editing: closing.includes('locations') ? false : u.editing,
  });
  ignorePops++;
  history.go(-closing.length);
}

export function updateUi(patch: Partial<Ui>): void {
  ui.set(u => ({ ...u, ...patch }));
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignorePops) {
      ignorePops--;
      return;
    }
    ui.set(u => (u.open.length ? { ...u, open: u.open.slice(0, -1), editing: false } : u));
  });
}
