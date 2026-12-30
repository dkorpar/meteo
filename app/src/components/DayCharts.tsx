import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { Step } from '../../../shared/types.ts';
import {
  type Axis,
  arrowSteps,
  dayAxis,
  monotonePath,
  niceMax,
  rainBars,
  rainTotal,
  stepHours,
  ticks,
  WIND_CLASSES,
  windClass,
  windSummary,
  windTo,
  xOf,
} from '../lib/charts.ts';
import { cx } from '../lib/cx.ts';
import { deg, hourLabel } from '../lib/format.ts';
import type { Settings } from '../state/settings.ts';
import { CARD, PAD } from './card.ts';

/** Right gutter for the value labels; the same in every chart, so the times line up */
const GUTTER = 46;
/** Time labels under each plot */
const AXIS_H = 16;
const ARROW_ROW = 16;

interface Props {
  date: string;
  /** The day's steps */
  steps: Step[];
  /** The whole forecast, for the step lengths */
  all: Step[];
  s: Settings;
}

function useWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      if (el.clientWidth) setWidth(el.clientWidth);
    };
    read();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/** Temperature, wind and rain for one day on a shared 00–24 axis */
export function DayCharts({ date, steps, all, s }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // Card content width: the cards have 16 px padding on each side
  const width = useWidth(ref, 340) - 32;
  if (!steps.length) return null;
  const axis = dayAxis(date);
  const pw = Math.max(120, width - GUTTER);
  const plot: Plot = { pw, x: xOf(axis, pw), ticks: ticks(axis) };
  return (
    <div ref={ref}>
      <TempChart steps={steps} s={s} plot={plot} />
      <WindChart steps={steps} all={all} s={s} plot={plot} />
      <RainChart steps={steps} all={all} s={s} plot={plot} axis={axis} />
    </div>
  );
}

interface Plot {
  pw: number;
  x: (t: number) => number;
  ticks: number[];
}

function ChartCard({
  id,
  title,
  detail,
  children,
}: {
  id: string;
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <section data-testid={`chart-${id}`} className={cx(CARD, PAD)}>
      <h3 className="mb-2 flex items-baseline justify-between gap-3">
        <span className="caption text-(--muted)">{title}</span>
        {detail && (
          <span data-testid="chart-detail" className="text-(--muted) text-[13px] tabular-nums">
            {detail}
          </span>
        )}
      </h3>
      {children}
    </section>
  );
}

/** Dashed lines at 06, 12 and 18, the baseline and the time labels below a plot `ph` high */
function TimeGrid({ plot, ph, s }: { plot: Plot; ph: number; s: Settings }) {
  return (
    <>
      {plot.ticks.slice(1).map(t => (
        <line key={t} x1={plot.x(t)} x2={plot.x(t)} y1={0} y2={ph} className="stroke-(--line)" strokeDasharray="3 3" />
      ))}
      <line x1={0} x2={plot.pw} y1={ph} y2={ph} className="stroke-(--line)" />
      {plot.ticks.map((t, i) => (
        <text
          key={t}
          x={plot.x(t)}
          y={ph + 12}
          textAnchor={i === 0 ? 'start' : 'middle'}
          className="fill-(--muted) text-[10px]"
        >
          {hourLabel(t, s.clock)}
        </text>
      ))}
    </>
  );
}

const TEMP_H = 96;
const TEMP_PAD = 18;

function TempChart({ steps, s, plot }: { steps: Step[]; s: Settings; plot: Plot }) {
  const value = (c: number) => (s.unit === 'F' ? (c * 9) / 5 + 32 : c);
  const values = steps.map(st => value(st[1]));
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const y = (v: number) => (hi === lo ? TEMP_H / 2 : TEMP_PAD + (1 - (v - lo) / (hi - lo)) * (TEMP_H - 2 * TEMP_PAD));
  const points = steps.map((st, i): [number, number] => [plot.x(st[0]), y(values[i] ?? 0)]);
  const line = monotonePath(points);
  const first = points[0] ?? [0, 0];
  const last = points.at(-1) ?? first;
  const iLo = values.indexOf(lo);
  const iHi = values.indexOf(hi);
  const marks = iLo === iHi ? [iHi] : [iHi, iLo];
  const label = `Temperature from ${deg(steps[iLo]?.[1] ?? 0, s.unit)} to ${deg(steps[iHi]?.[1] ?? 0, s.unit)}`;
  return (
    <ChartCard id="temp" title="Temperature">
      <svg width={plot.pw + GUTTER} height={TEMP_H + AXIS_H} role="img" aria-label={label} className="overflow-visible">
        <TimeGrid plot={plot} ph={TEMP_H} s={s} />
        <path d={`${line}L${last[0]},${TEMP_H}L${first[0]},${TEMP_H}Z`} className="fill-current opacity-8" />
        <path
          d={line}
          className="fill-none stroke-current"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {marks.map(i => {
          const [px, py] = points[i] ?? first;
          const above = i === iHi;
          return (
            <g key={i}>
              <circle cx={px} cy={py} r={3.5} className="fill-current" />
              <text
                x={Math.min(Math.max(px, 10), plot.pw - 10)}
                y={above ? py - 8 : py + 16}
                textAnchor="middle"
                className="fill-current font-semibold text-[12px]"
              >
                {deg(steps[i]?.[1] ?? 0, s.unit)}
              </text>
            </g>
          );
        })}
      </svg>
    </ChartCard>
  );
}

const WIND_H = 60;
// Arrow pointing up; rotated to where the wind blows
const ARROW = 'M0,-6L4.5,5L0,2.5L-4.5,5Z';

function WindChart({ steps, all, s, plot }: { steps: Step[]; all: Step[]; s: Settings; plot: Plot }) {
  const summary = windSummary(steps);
  const pxPerS = (plot.x(3600) - plot.x(0)) / 3600;
  return (
    <ChartCard id="wind" title="Wind" detail={summary}>
      <svg
        width={plot.pw + GUTTER}
        height={ARROW_ROW + WIND_H + AXIS_H}
        role="img"
        aria-label={`Wind: ${summary}`}
        className="overflow-visible"
      >
        {arrowSteps(steps, all).map(st => {
          const to = windTo(st[3]);
          const cx0 = Math.min(Math.max(plot.x(st[0]), 6), plot.pw - 6);
          return to === null ? (
            <circle key={st[0]} cx={cx0} cy={8} r={1.8} className="fill-current opacity-60" />
          ) : (
            <path
              key={st[0]}
              d={ARROW}
              transform={`translate(${cx0} 8) rotate(${to})`}
              className="fill-current opacity-80"
            />
          );
        })}
        <g transform={`translate(0 ${ARROW_ROW})`}>
          {[1, 2, 3, 4].map(c => {
            const gy = WIND_H - (c / 4) * WIND_H;
            return (
              <g key={c}>
                <line x1={0} x2={plot.pw} y1={gy} y2={gy} className="stroke-(--line)" strokeDasharray="3 3" />
                <text x={plot.pw + 6} y={gy + 3.5} className="fill-(--muted) text-[10px]">
                  {WIND_CLASSES[c]?.name}
                </text>
              </g>
            );
          })}
          <TimeGrid plot={plot} ph={WIND_H} s={s} />
          {steps.map(st => {
            const c = windClass(st[3]);
            const bw = Math.min(14, Math.max(3, stepHours(st, all) * 3600 * pxPerS * 0.6));
            const h = c ? (c / 4) * WIND_H : 2;
            const bx = Math.min(Math.max(plot.x(st[0]) - bw / 2, 0), plot.pw - bw);
            return (
              <rect
                key={st[0]}
                x={bx}
                y={WIND_H - h}
                width={bw}
                height={h}
                rx={2}
                className="fill-current opacity-45"
              />
            );
          })}
        </g>
      </svg>
    </ChartCard>
  );
}

const RAIN_H = 60;

function RainChart({ steps, all, s, plot, axis }: { steps: Step[]; all: Step[]; s: Settings; plot: Plot; axis: Axis }) {
  const total = rainTotal(steps);
  if (total === 0) {
    return (
      <ChartCard id="rain" title="Rain">
        <p className="text-[15px]">No rain expected</p>
      </ChartCard>
    );
  }
  const bars = rainBars(steps, all, axis);
  const top = niceMax(Math.max(...bars.map(b => b.rate)));
  return (
    <ChartCard id="rain" title="Rain" detail={`${total} mm`}>
      <svg
        width={plot.pw + GUTTER}
        height={RAIN_H + AXIS_H}
        role="img"
        aria-label={`${total} mm of rain`}
        className="overflow-visible"
      >
        {[1, 0.5].map(k => (
          <g key={k}>
            <line
              x1={0}
              x2={plot.pw}
              y1={RAIN_H * (1 - k)}
              y2={RAIN_H * (1 - k)}
              className="stroke-(--line)"
              strokeDasharray="3 3"
            />
            <text x={plot.pw + 6} y={RAIN_H * (1 - k) + 3.5} className="fill-(--muted) text-[10px]">
              {k === 1 ? `${top} mm/h` : top / 2}
            </text>
          </g>
        ))}
        <TimeGrid plot={plot} ph={RAIN_H} s={s} />
        {bars.map(b => {
          if (b.mm <= 0) return null;
          const h = Math.max(1.5, (b.rate / top) * RAIN_H);
          const bx = plot.x(b.from) + 0.5;
          return (
            <rect
              key={b.to}
              x={bx}
              y={RAIN_H - h}
              width={Math.max(1.5, plot.x(b.to) - bx - 0.5)}
              height={h}
              rx={1.5}
              className="fill-(--pop)"
            />
          );
        })}
      </svg>
    </ChartCard>
  );
}
