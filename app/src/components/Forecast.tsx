import type { ReactNode } from 'react';
import { groupOf } from '../../../shared/symbols.ts';
import type { AirStation, Current, Day } from '../../../shared/types.ts';
import { categoryOf, stationTitle } from '../lib/air.ts';
import { cx } from '../lib/cx.ts';
import { type ClockFormat, dayShort, deg, issuedLabel, temp, type Unit, windText } from '../lib/format.ts';
import { LABEL } from '../lib/theme.ts';
import type { LocationForecast } from '../lib/views.ts';
import { AlertCard } from './AlertCard.tsx';
import { AqiBadge } from './AqiBadge.tsx';
import { Credit } from './Credit.tsx';
import { CARD, PAD } from './card.ts';
import { Drop, Forward, RainChance, Umbrella, Wind } from './glyphs.tsx';
import { Strip } from './Strip.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

interface Props extends LocationForecast {
  /** Measured wind and humidity for the stats card */
  observed: Current | null;
  county: string | undefined;
  now: number;
  /** Zagreb date of `now` */
  today: string;
  unit: Unit;
  clock: ClockFormat;
  reduceMotion: boolean;
  onOpenWarning: () => void;
  onOpenAir: () => void;
  onOpenDay: (index: number) => void;
}

/** Hero, warning, hourly, stats, air quality, 7 days and the footer of a location */
export function Forecast({
  current,
  days,
  hours,
  rainLine,
  warnings,
  air,
  stale,
  observed,
  county,
  now,
  today,
  unit,
  clock,
  reduceMotion,
  onOpenWarning,
  onOpenAir,
  onOpenDay,
}: Props) {
  const first = days[0];
  const top = warnings[0];
  return (
    <>
      <div className="pb-2 text-center">
        <WeatherIcon
          className="mx-auto mt-1 -mb-1.5 size-[210px]"
          symbol={current.symbol}
          size={210}
          animated
          reduceMotion={reduceMotion}
          decorative
        />
        {/* The degree sign is absolutely positioned so only the digits are centred */}
        <div
          data-testid="temp"
          data-measured={current.measured || undefined}
          className="relative inline-block font-extralight text-[84px] leading-none tracking-[-3px] tabular-nums"
        >
          {temp(current.temp, unit)}
          <sup className="absolute top-[0.06em] left-full ml-1 text-[0.5em] leading-none tracking-normal">°</sup>
        </div>
        <div className="mt-2 font-medium text-[19px]">{LABEL[groupOf(current.symbol)]}</div>
        {first ? (
          <div data-testid="hl" className="mt-[3px] text-(--muted) text-[15px] tabular-nums">
            L {deg(first.lo, unit)} · H {deg(first.hi, unit)}
          </div>
        ) : null}
      </div>
      {top ? (
        <div role="alert">
          <AlertCard
            warning={top}
            now={now}
            clock={clock}
            county={county}
            more={warnings.length - 1}
            onClick={onOpenWarning}
          />
        </div>
      ) : null}
      <div className={cx(CARD, PAD)}>
        <Strip items={hours} rainLine={rainLine} unit={unit} clock={clock} />
      </div>
      <StatsCard observed={observed} today={first} />
      {air ? <AirCard station={air} onOpen={onOpenAir} /> : null}
      <DaysCard days={days} today={today} unit={unit} onOpenDay={onOpenDay} />
      <Credit />
      {stale !== null ? (
        <div data-testid="stale" className="pt-1 text-center text-(--muted) text-[10.5px]">
          {issuedLabel(stale, now, clock)}
        </div>
      ) : null}
    </>
  );
}

function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="flex-1 text-center not-first:border-(--line) not-first:border-l [&>svg]:mx-auto [&>svg]:text-(--muted)">
      {icon}
      <div data-testid="stat-value" className="mt-1.5 font-semibold text-[16px] tabular-nums">
        {value}
      </div>
      <div className="text-(--muted) text-[11px]">{label}</div>
    </div>
  );
}

function StatsCard({ observed, today }: { observed: Current | null; today: Day | undefined }) {
  return (
    <div className={cx(CARD, 'flex py-3.5')}>
      <Stat icon={<Wind />} value={windText(observed)} label="Wind" />
      <Stat icon={<Drop />} value={observed?.humidity != null ? `${observed.humidity}%` : '–'} label="Humidity" />
      <Stat icon={<Umbrella />} value={today ? `${today.pop}%` : '–'} label="Rain chance" />
    </div>
  );
}

function AirCard({ station, onOpen }: { station: AirStation; onOpen: () => void }) {
  const c = categoryOf(station.aqi);
  return (
    <button
      type="button"
      data-testid="air"
      className={cx(CARD, PAD, 'block w-full text-left')}
      onClick={onOpen}
      aria-label={`Air quality ${station.aqi}, ${c.name}. Open details`}
    >
      <span className="caption mb-2 block text-(--muted)">Air quality</span>
      <span className="flex items-center gap-3">
        <AqiBadge aqi={station.aqi} size={40} />
        <span className="min-w-0 flex-1">
          <b data-testid="air-category" className="block font-semibold text-[16px]">
            {c.name}
          </b>
          {/* A long district is cut, the distance stays */}
          <small className="flex text-(--muted) text-[13px]">
            <span className="truncate">{stationTitle(station)}</span>
            <span className="flex-none whitespace-pre"> · {station.km} km</span>
          </small>
        </span>
        <Forward />
      </span>
    </button>
  );
}

interface DaysProps {
  days: Day[];
  today: string;
  unit: Unit;
  onOpenDay: (index: number) => void;
}

function DaysCard({ days, today, unit, onOpenDay }: DaysProps) {
  return (
    <div className={cx(CARD, PAD)}>
      <h3 className="caption mb-1.5 text-(--muted)">7 days</h3>
      {days.map((d, i) => (
        <button
          type="button"
          data-testid="day"
          className="grid w-full grid-cols-[1fr_40px_110px_58px] items-center gap-x-3 border-(--line) border-t py-[5px] text-left text-[16px] first-of-type:border-t-0 last:pb-0"
          key={d.date}
          onClick={() => onOpenDay(i)}
          aria-label={`${dayShort(d.date, today)}: forecast by hour`}
        >
          <span>{dayShort(d.date, today)}</span>
          <WeatherIcon className="mx-auto size-9" symbol={d.symbol} size={36} day />
          <Range lo={d.lo} hi={d.hi} unit={unit} />
          <RainChance pop={d.pop} />
        </button>
      ))}
    </div>
  );
}

/** "lo – hi" centred on the dash, lo muted */
function Range({ lo, hi, unit }: { lo: number; hi: number; unit: Unit }) {
  return (
    <span className="grid grid-cols-[1fr_16px_1fr] items-center whitespace-nowrap tabular-nums">
      <span className="text-right text-(--muted)">{deg(lo, unit)}</span>
      <span className="text-center text-(--muted)">–</span>
      <span className="text-left">{deg(hi, unit)}</span>
    </span>
  );
}
