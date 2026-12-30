import { categoryOf } from '../lib/air.ts';

interface Props {
  aqi: number;
  size: number;
}

/** Round AQI badge in the category colour */
export function AqiBadge({ aqi, size }: Props) {
  const c = categoryOf(aqi);
  return (
    <span
      data-testid="aqi-badge"
      data-colour={c.colour}
      className="grid flex-none place-items-center rounded-full font-semibold tabular-nums on-light:icon-edge"
      style={{ width: size, height: size, background: c.colour, color: c.ink, fontSize: Math.round(size * 0.38) }}
    >
      {aqi}
    </span>
  );
}
