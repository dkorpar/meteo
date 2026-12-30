import { memo, type ReactNode, useMemo } from 'react';
import { displayName } from '../../../shared/names.ts';
import { groupOf } from '../../../shared/symbols.ts';
import type { AirStation, Current, Day, LocationFile, StaticLocation, Warning } from '../../../shared/types.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { categoryOf, primaryAir, stationTitle } from '../lib/air.ts';
import { cx } from '../lib/cx.ts';
import { isStale, nextHours, nowValues, todayWarnings, visibleDays, withNow } from '../lib/forecast.ts';
import { dayShort, deg, temp, timeLabel } from '../lib/format.ts';
import { useLocation } from '../lib/locations.ts';
import { type StripItem, stripItems } from '../lib/strip.ts';
import { LABEL } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { HERE } from '../state/places.ts';
import { type Settings, settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { openLayer } from '../state/ui.ts';
import { failedFor, fileFor, loadLocation, weather } from '../state/weather.ts';
import { AqiBadge } from './AirBadge.tsx';
import { AlertCard } from './AlertCard.tsx';
import { CARD, PAD } from './card.ts';
import { Arrow, Chevron, Drop, Forward, Gear, Pin, RainChance, Umbrella, Wind } from './glyphs.tsx';
import { Strip } from './Strip.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

interface Props {
  page: string;
  code: string;
}

export function LocationView({ page, code }: Props) {
  const s = useStore(settings);
  const now = useStore(clock);
  const w = useStore(weather);
  const file = fileFor(w, code);
  const failed = failedFor(w, code);
  const place = useLocation(code);
  const name = displayName(code);

  return (
    <>
      <TopBar icon={page === HERE ? <Arrow size={14} /> : <Pin />} name={name} />
      {file ? (
        <Forecast file={file} now={now} s={s} place={place} />
      ) : failed ? (
        <div className={EMPTY}>
          <p>Weather data is unavailable.</p>
          <button
            type="button"
            className="rounded-full bg-(--card) px-[18px] py-2 font-semibold"
            onClick={() => loadLocation(code)}
          >
            Retry
          </button>
        </div>
      ) : (
        <div className={EMPTY} aria-busy="true" />
      )}
    </>
  );
}

/** Page name (opens Locations) and the settings button */
export function TopBar({ icon, name }: { icon: ReactNode; name: string }) {
  return (
    <div className="mt-1.5 flex items-center justify-between">
      <button
        type="button"
        className="flex items-center gap-1.5 px-0.5 py-1.5 font-semibold text-[15px]"
        onClick={() => openLayer('locations')}
        aria-label={`${name}, open Locations`}
      >
        {icon} {name} <Chevron />
      </button>
      <button
        type="button"
        className="grid size-[38px] place-items-center rounded-full bg-(--card)"
        onClick={() => openLayer('settings')}
        aria-label="Settings"
      >
        <Gear />
      </button>
    </div>
  );
}
const EMPTY = 'grid min-h-[60vh] place-content-center justify-items-center gap-3 text-[16px]';

interface ForecastProps {
  file: LocationFile;
  now: number;
  s: Settings;
  place: StaticLocation | undefined;
}

const Forecast = memo(function Forecast({ file, now, s, place }: ForecastProps) {
  const view = useMemo(() => {
    const current = nowValues(file, now);
    const visible = visibleDays(file.days, now);
    // Today's range includes the measured temperature, so the hero never reads "6°" over "H 5°"
    const days = visible[0] ? [withNow(visible[0], current?.temp), ...visible.slice(1)] : visible;
    const hours = nextHours(file.steps, now);
    return {
      current,
      days,
      hours: stripItems(hours, now, hours.at(-1)?.[0] ?? now, place, current),
      warnings: todayWarnings(file.warnings, now),
      air: primaryAir(file, now),
    };
  }, [file, now, place]);
  const { current, days, hours, warnings, air } = view;
  const today = days[0];
  if (!current) return null;
  const group = groupOf(current.symbol);

  return (
    <>
      <div className="pb-2 text-center">
        <WeatherIcon
          className="mx-auto mt-1 -mb-1.5 size-[210px]"
          symbol={current.symbol}
          size={210}
          animated
          decorative
        />
        {/* The degree sign is absolutely positioned so only the digits are centred */}
        <div
          data-testid="temp"
          data-measured={current.measured || undefined}
          className="relative inline-block font-extralight text-[84px] leading-none tracking-[-3px] tabular-nums"
        >
          {temp(current.temp, s.unit)}
          <sup className="absolute top-[0.06em] left-full ml-1 text-[0.5em] leading-none tracking-normal">°</sup>
        </div>
        <div className="mt-2 font-medium text-[19px]">{LABEL[group]}</div>
        {today && (
          <div data-testid="hl" className="mt-[3px] text-(--muted) text-[15px] tabular-nums">
            L {deg(today.lo, s.unit)} · H {deg(today.hi, s.unit)}
          </div>
        )}
      </div>
      {warnings[0] && <WarningCard warnings={warnings} now={now} s={s} county={place?.county} />}
      <HourlyCard items={hours} s={s} />
      <StatsCard current={file.now} today={today} />
      {air && <AirCard station={air} />}
      <DaysCard days={days} now={now} s={s} />
      <Footer issued={isStale(file, now) ? file.run.issued : null} now={now} s={s} />
    </>
  );
});

function WarningCard({ warnings, now, s, county }: { warnings: Warning[]; now: number; s: Settings; county?: string }) {
  const top = warnings[0] as Warning;
  return (
    <div role="alert">
      <AlertCard
        warning={top}
        now={now}
        s={s}
        county={county}
        more={warnings.length - 1}
        onClick={() => openLayer('croatia', { croatiaDay: 0, croatiaCounty: top.area })}
      />
    </div>
  );
}

function HourlyCard({ items, s }: { items: StripItem[]; s: Settings }) {
  return (
    <div className={cx(CARD, PAD)}>
      <Strip items={items} s={s} />
    </div>
  );
}

function windText(c: Current | null): string {
  if (!c || c.wind === null) return '–';
  if (c.windDir === 'C' || c.wind === 0) return 'Calm';
  return `${c.windDir ?? ''} ${Math.round(c.wind)} m/s`.trim();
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

function StatsCard({ current, today }: { current: Current | null; today: Day | undefined }) {
  return (
    <div className={cx(CARD, 'flex py-3.5')}>
      <Stat icon={<Wind />} value={windText(current)} label="Wind" />
      <Stat icon={<Drop />} value={current?.humidity != null ? `${current.humidity}%` : '–'} label="Humidity" />
      <Stat icon={<Umbrella />} value={today ? `${today.pop}%` : '–'} label="Rain chance" />
    </div>
  );
}

function AirCard({ station }: { station: AirStation }) {
  const c = categoryOf(station.aqi);
  return (
    <button
      type="button"
      data-testid="air"
      className={cx(CARD, PAD, 'block w-full text-left')}
      onClick={() => openLayer('air', { airStation: 0 })}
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

function DaysCard({ days, now, s }: { days: Day[]; now: number; s: Settings }) {
  const today = zagrebDate(now);
  return (
    <div className={cx(CARD, PAD)}>
      <h3 className="caption mb-1.5 text-(--muted)">7 days</h3>
      {days.map((d, i) => (
        <button
          type="button"
          data-testid="day"
          className="grid w-full grid-cols-[1fr_40px_110px_58px] items-center gap-x-3 border-(--line) border-t py-[5px] text-left text-[16px] first-of-type:border-t-0 last:pb-0"
          key={d.date}
          onClick={() => openLayer('day', { day: i })}
          aria-label={`${dayShort(d.date, today)}: forecast by hour`}
        >
          <span>{dayShort(d.date, today)}</span>
          <WeatherIcon className="mx-auto size-9" symbol={d.symbol} size={36} day />
          <Range lo={d.lo} hi={d.hi} unit={s.unit} />
          <RainChance pop={d.pop} />
        </button>
      ))}
    </div>
  );
}

export const Range = ({ lo, hi, unit }: { lo: number; hi: number; unit: Settings['unit'] }) => (
  <span className="grid grid-cols-[1fr_16px_1fr] items-center whitespace-nowrap tabular-nums">
    <span className="text-right text-(--muted)">{deg(lo, unit)}</span>
    <span className="text-center text-(--muted)">–</span>
    <span className="text-left">{deg(hi, unit)}</span>
  </span>
);

/** `className` replaces the default colour */
export function Credit({ className }: { className?: string }) {
  return (
    <div className={cx('pt-4 text-center text-[10.5px]', className ?? 'text-(--muted)')}>
      Source: DHMZ /{' '}
      <a href="https://meteo.hr" target="_blank" rel="noopener noreferrer">
        meteo.hr
      </a>
    </div>
  );
}

function Footer({ issued, now, s }: { issued: number | null; now: number; s: Settings }) {
  const today = zagrebDate(now);
  return (
    <>
      <Credit />
      {issued !== null && (
        <div data-testid="stale" className="pt-1 text-center text-(--muted) text-[10.5px]">
          Forecast from {zagrebDate(issued) === today ? '' : `${dayShort(zagrebDate(issued), today)} `}
          {timeLabel(issued, s.clock)}
        </div>
      )}
    </>
  );
}
