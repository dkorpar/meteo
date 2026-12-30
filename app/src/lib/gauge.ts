// Geometry of the air drawer's AQI gauge and pollutant rings.
import { aqiFraction } from '../../../shared/aqi.ts';
import { CATEGORIES } from './air.ts';

// A half circle from the left (0) to the right (500), one equal arc per category
export const GAUGE = { w: 220, h: 122, cx: 110, cy: 112, r: 92, stroke: 14 } as const;
const GAP = 0.012;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Point at fraction `f` of the arc, rounded to 0.1 px */
export function gaugePoint(f: number): [x: number, y: number] {
  const a = Math.PI * (1 - f);
  return [r1(GAUGE.cx + GAUGE.r * Math.cos(a)), r1(GAUGE.cy - GAUGE.r * Math.sin(a))];
}

/** Marker position of an AQI on the gauge */
export const gaugeMarker = (aqi: number) => gaugePoint(aqiFraction(aqi));

const arc = (from: number, to: number) => {
  const [x0, y0] = gaugePoint(from);
  const [x1, y1] = gaugePoint(to);
  return `M${x0} ${y0}A${GAUGE.r} ${GAUGE.r} 0 0 1 ${x1} ${y1}`;
};

/** The six category arcs, with a small gap between them and round outer ends */
export const GAUGE_ARCS = CATEGORIES.map((c, i) => ({
  colour: c.colour,
  name: c.name,
  d: arc(i / 6 + (i ? GAP : 0), (i + 1) / 6 - (i < 5 ? GAP : 0)),
  round: i === 0 || i === 5,
}));

export const RING = { size: 66, r: 28, stroke: 6 } as const;
export const RING_CIRC = 2 * Math.PI * RING.r;

/** Dash offset of a pollutant ring: empty until `grown`, then filled to its sub-index (at least a dot) */
export const ringOffset = (aqi: number, grown: boolean) =>
  grown ? RING_CIRC * (1 - Math.max(0.02, aqiFraction(aqi))) : RING_CIRC;
