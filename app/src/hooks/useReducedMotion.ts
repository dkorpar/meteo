import { reducedMotion } from '../state/media.ts';
import { useStore } from '../state/store.ts';

/** True when the user asked for less motion: no animated icons, no slide transitions. */
export const useReducedMotion = (): boolean => useStore(reducedMotion);
