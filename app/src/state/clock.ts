import { createStore } from './store.ts';

/** Current time in epoch seconds, refreshed every minute so past steps drop off. */
export const clock = createStore(Math.floor(Date.now() / 1000));

export function tick(): void {
  clock.set(Math.floor(Date.now() / 1000));
}

export function startClock(): () => void {
  const id = setInterval(tick, 60_000);
  return () => clearInterval(id);
}
