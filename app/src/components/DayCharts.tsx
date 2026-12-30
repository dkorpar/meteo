import type { ReactNode, Ref } from 'react';
import { CHART, type DayChartsModel, WIND_CLASSES } from '../lib/charts.ts';
import { cx } from '../lib/cx.ts';
import { type ClockFormat, deg, hourLabel, type Unit } from '../lib/format.ts';
import { CARD, PAD } from './card.ts';

// Arrow pointing up; rotated to where the wind blows
const ARROW = 'M0,-6L4.5,5L0,2.5L-4.5,5Z';
const WIND_GRID = [1, 2, 3, 4].map(c => ({ c, y: CHART.windH - (c / 4) * CHART.windH, name: WIND_CLASSES[c]?.name }));
const RAIN_GRID = [1, 0.5];

interface Props {
  /** Measures the card width (useWidth) */
  ref: Ref<HTMLDivElement>;
  charts: DayChartsModel | null;
  unit: Unit;
  clock: ClockFormat;
}

/** Temperature, wind and rain for one day on a shared 00–24 axis */
export function DayCharts({ ref, charts, unit, clock }: Props) {
  if (!charts) return null;
  const { pw, temp, wind, rain } = charts;
  const width = pw + CHART.gutter;
  return (
    <div ref={ref}>
      <ChartCard id="temp" title="Temperature">
        <svg
          width={width}
          height={CHART.tempH + CHART.axisH}
          role="img"
          aria-label={`Temperature from ${deg(temp.lo, unit)} to ${deg(temp.hi, unit)}`}
          className="overflow-visible"
        >
          <TimeGrid pw={pw} ticks={charts.ticks} ph={CHART.tempH} clock={clock} />
          <path d={temp.area} className="fill-current opacity-8" />
          <path
            d={temp.line}
            className="fill-none stroke-current"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {temp.marks.map(m => (
            <g key={`${m.x}${m.y}`}>
              <circle cx={m.x} cy={m.y} r={3.5} className="fill-current" />
              <text x={m.labelX} y={m.labelY} textAnchor="middle" className="fill-current font-semibold text-[12px]">
                {deg(m.temp, unit)}
              </text>
            </g>
          ))}
        </svg>
      </ChartCard>

      <ChartCard id="wind" title="Wind" detail={wind.summary}>
        <svg
          width={width}
          height={CHART.arrowRow + CHART.windH + CHART.axisH}
          role="img"
          aria-label={`Wind: ${wind.summary}`}
          className="overflow-visible"
        >
          {wind.arrows.map(a =>
            a.to === null ? (
              <circle key={a.t} cx={a.x} cy={8} r={1.8} className="fill-current opacity-60" />
            ) : (
              <path
                key={a.t}
                d={ARROW}
                transform={`translate(${a.x} 8) rotate(${a.to})`}
                className="fill-current opacity-80"
              />
            ),
          )}
          <g transform={`translate(0 ${CHART.arrowRow})`}>
            {WIND_GRID.map(g => (
              <g key={g.c}>
                <line x1={0} x2={pw} y1={g.y} y2={g.y} className="stroke-(--line)" strokeDasharray="3 3" />
                <text x={pw + 6} y={g.y + 3.5} className="fill-(--muted) text-[10px]">
                  {g.name}
                </text>
              </g>
            ))}
            <TimeGrid pw={pw} ticks={charts.ticks} ph={CHART.windH} clock={clock} />
            {wind.bars.map(b => (
              <rect key={b.key} x={b.x} y={b.y} width={b.w} height={b.h} rx={2} className="fill-current opacity-45" />
            ))}
          </g>
        </svg>
      </ChartCard>

      {rain.total === 0 ? (
        <ChartCard id="rain" title="Rain">
          <p className="text-[15px]">No rain expected</p>
        </ChartCard>
      ) : (
        <ChartCard id="rain" title="Rain" detail={`${rain.total} mm`}>
          <svg
            width={width}
            height={CHART.rainH + CHART.axisH}
            role="img"
            aria-label={`${rain.total} mm of rain`}
            className="overflow-visible"
          >
            {RAIN_GRID.map(k => {
              const y = CHART.rainH * (1 - k);
              return (
                <g key={k}>
                  <line x1={0} x2={pw} y1={y} y2={y} className="stroke-(--line)" strokeDasharray="3 3" />
                  <text x={pw + 6} y={y + 3.5} className="fill-(--muted) text-[10px]">
                    {k === 1 ? `${rain.top} mm/h` : rain.top / 2}
                  </text>
                </g>
              );
            })}
            <TimeGrid pw={pw} ticks={charts.ticks} ph={CHART.rainH} clock={clock} />
            {rain.bars.map(b => (
              <rect key={b.key} x={b.x} y={b.y} width={b.w} height={b.h} rx={1.5} className="fill-(--pop)" />
            ))}
          </svg>
        </ChartCard>
      )}
    </div>
  );
}

interface CardProps {
  id: string;
  title: string;
  detail?: string;
  children: ReactNode;
}

function ChartCard({ id, title, detail, children }: CardProps) {
  return (
    <section data-testid={`chart-${id}`} className={cx(CARD, PAD)}>
      <h3 className="mb-2 flex items-baseline justify-between gap-3">
        <span className="caption text-(--muted)">{title}</span>
        {detail ? (
          <span data-testid="chart-detail" className="text-(--muted) text-[13px] tabular-nums">
            {detail}
          </span>
        ) : null}
      </h3>
      {children}
    </section>
  );
}

interface GridProps {
  pw: number;
  ticks: DayChartsModel['ticks'];
  /** Plot height */
  ph: number;
  clock: ClockFormat;
}

/** Dashed lines at 06, 12 and 18, the baseline and the time labels below a plot */
function TimeGrid({ pw, ticks, ph, clock }: GridProps) {
  return (
    <>
      {ticks.slice(1).map(t => (
        <line key={t.t} x1={t.x} x2={t.x} y1={0} y2={ph} className="stroke-(--line)" strokeDasharray="3 3" />
      ))}
      <line x1={0} x2={pw} y1={ph} y2={ph} className="stroke-(--line)" />
      {ticks.map((t, i) => (
        <text
          key={t.t}
          x={t.x}
          y={ph + 12}
          textAnchor={i === 0 ? 'start' : 'middle'}
          className="fill-(--muted) text-[10px]"
        >
          {hourLabel(t.t, clock)}
        </text>
      ))}
    </>
  );
}
