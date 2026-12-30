// prefers-reduced-motion, with one shared matchMedia listener for the whole app.
import { createStore } from './store.ts';

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export const reducedMotion = createStore(query?.matches ?? false);

query?.addEventListener('change', e => reducedMotion.set(e.matches));
