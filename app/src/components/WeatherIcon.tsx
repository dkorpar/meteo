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

const iconUrl = (group: Group, night: boolean, animated: boolean) =>
  `${base}icons/${animated ? 'fill' : 'fill-static'}/${SLUG[group][night ? 1 : 0]}.svg`;

interface Props {
  /** DHMZ symbol, e.g. "4n" */
  symbol: string;
  size: number;
  /** Large animated icon (hero, day drawer) */
  animated?: boolean;
  /** Show the animated icon's still version (prefers-reduced-motion) */
  reduceMotion?: boolean;
  /** Use the day variant even for night symbols (daily rows) */
  day?: boolean;
  className?: string;
  decorative?: boolean;
}

/** Meteocons icon of a DHMZ symbol */
export function WeatherIcon({
  symbol,
  size,
  animated = false,
  reduceMotion = false,
  day = false,
  className,
  decorative = false,
}: Props) {
  const group = groupOf(symbol);
  return (
    <img
      // Small static icons get a soft edge on light backgrounds
      className={cx(className, !animated && 'on-light:icon-edge')}
      src={iconUrl(group, !day && isNight(symbol), animated && !reduceMotion)}
      width={size}
      height={size}
      alt={decorative ? '' : LABEL[group]}
      decoding="async"
      draggable={false}
    />
  );
}
