import { useSyncExternalStore } from 'react';
import { type Group, groupOf, isNight } from '../../../shared/symbols.ts';
import { cx } from '../lib/cx.ts';
import { LABEL } from '../lib/theme.ts';

const SLUG: Record<Group, [day: string, night: string]> = {
  clear: ['clear-day', 'clear-night'],
  partly: ['partly-cloudy-day', 'partly-cloudy-night'],
  cloudy: ['overcast-day', 'overcast-night'],
  rain: ['rain', 'rain'],
  storm: ['thunderstorms-day-rain', 'thunderstorms-night-rain'],
  snow: ['snow', 'snow'],
  sleet: ['sleet', 'sleet'],
  fog: ['fog-day', 'fog-night'],
};

const base = import.meta.env.BASE_URL;
const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    cb => {
      motionQuery?.addEventListener('change', cb);
      return () => motionQuery?.removeEventListener('change', cb);
    },
    () => motionQuery?.matches ?? false,
    () => false,
  );
}

export function iconUrl(group: Group, night: boolean, animated = false): string {
  return `${base}icons/${animated ? 'fill' : 'fill-static'}/${SLUG[group][night ? 1 : 0]}.svg`;
}

interface Props {
  /** DHMZ symbol, e.g. "4n" */
  symbol: string;
  size: number;
  animated?: boolean;
  /** Use the day variant even for night symbols (daily rows) */
  day?: boolean;
  className?: string;
  decorative?: boolean;
}

export function WeatherIcon({ symbol, size, animated = false, day = false, className, decorative = false }: Props) {
  const reduce = useReducedMotion();
  const group = groupOf(symbol);
  return (
    <img
      // Small static icons get a soft edge on light backgrounds
      className={cx(className, !animated && 'on-light:icon-edge')}
      src={iconUrl(group, !day && isNight(symbol), animated && !reduce)}
      width={size}
      height={size}
      alt={decorative ? '' : LABEL[group]}
      decoding="async"
      draggable={false}
    />
  );
}
