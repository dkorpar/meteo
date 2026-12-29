import { memo, useMemo } from 'react';
import { displayName } from '../../../shared/names.ts';
import { groupOf } from '../../../shared/symbols.ts';
import type { Current, Day, LocationFile, Step, Warning } from '../../../shared/types.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { currentIndex, isStale, nextHours, todayWarnings, visibleDays } from '../lib/forecast.ts';
import { dayShort, deg, hourLabel, temp, timeLabel, windowLabel } from '../lib/format.ts';
import { useLocation } from '../lib/locations.ts';
import { ALERT_STYLE, LABEL } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { HERE } from '../state/places.ts';
import { type Settings, settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { openLayer } from '../state/ui.ts';
import { failedFor, fileFor, loadLocation, weather } from '../state/weather.ts';
import { Arrow, Chevron, Drop, Gear, Pin, RainChance, Umbrella, Wind } from './glyphs.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

const base = import.meta.env.BASE_URL;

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
  const county = useLocation(code)?.county;
  const name = displayName(code);

  return (
    <>
      <div className="topbar">
        <button
          type="button"
          className="place"
          onClick={() => openLayer('locations')}
          aria-label={`${name}, open Locations`}
        >
          {page === HERE ? <Arrow size={14} /> : <Pin />} {name} <Chevron />
        </button>
        <button type="button" className="iconbtn" onClick={() => openLayer('settings')} aria-label="Settings">
          <Gear />
        </button>
      </div>
      {file ? (
        <Forecast file={file} now={now} s={s} county={county} />
      ) : failed ? (
        <div className="empty">
          <p>Weather data is unavailable.</p>
          <button type="button" className="retry" onClick={() => loadLocation(code)}>
            Retry
          </button>
        </div>
      ) : (
        <div className="empty" aria-busy="true" />
      )}
    </>
  );
}

interface ForecastProps {
  file: LocationFile;
  now: number;
  s: Settings;
  county: string | undefined;
}

const Forecast = memo(function Forecast({ file, now, s, county }: ForecastProps) {
  const view = useMemo(() => {
    const current = file.steps[currentIndex(file.steps, now)];
    const days = visibleDays(file.days, now);
    return { current, days, hours: nextHours(file.steps, now), warnings: todayWarnings(file.warnings, now) };
  }, [file, now]);
  const { current, days, hours, warnings } = view;
  const today = days[0];
  if (!current) return null;
  const group = groupOf(current[2]);

  return (
    <>
      <div className="hero">
        <WeatherIcon className="hero-icon" symbol={current[2]} size={210} animated decorative />
        <div className="temp">
          {temp(current[1], s.unit)}
          <sup>°</sup>
        </div>
        <div className="cond">{LABEL[group]}</div>
        {today && (
          <div className="hl">
            L {deg(today.lo, s.unit)} · H {deg(today.hi, s.unit)}
          </div>
        )}
      </div>
      {warnings[0] && <WarningCard warnings={warnings} now={now} s={s} county={county} />}
      <HourlyCard hours={hours} now={now} s={s} />
      <StatsCard current={file.now} today={today} />
      <DaysCard days={days} now={now} s={s} />
      <Footer issued={isStale(file, now) ? file.run.issued : null} now={now} s={s} />
    </>
  );
});

function WarningCard({ warnings, now, s, county }: { warnings: Warning[]; now: number; s: Settings; county?: string }) {
  const top = warnings[0] as Warning;
  const style = ALERT_STYLE[top.level];
  const more = warnings.length - 1;
  return (
    <div role="alert">
      <button
        type="button"
        className={`card alert ${style}`}
        onClick={() => openLayer('croatia', { croatiaDay: 0, croatiaCounty: top.area })}
      >
        <span className="badge">
          <img src={`${base}icons/fill-static/code-${style}.svg`} width={32} height={32} alt="" />
        </span>
        <span>
          <b>{top.title}</b>
          <small>
            {county ? `${county} · ` : ''}
            {windowLabel(top.onset, top.expires, now, s.clock)}
            {more > 0 ? ` · +${more} more` : ''}
          </small>
        </span>
      </button>
    </div>
  );
}

function HourlyCard({ hours, now, s }: { hours: Step[]; now: number; s: Settings }) {
  // Reserve the rain line only when some hour has one, so the card stays evenly padded
  const hasPop = hours.some(h => h[5] >= 10);
  return (
    <div className="card">
      <div className="hours">
        {hours.map((h, i) => (
          <div className="hour" key={h[0]}>
            <div className="t">{i === 0 && h[0] <= now ? 'Now' : hourLabel(h[0], s.clock)}</div>
            <WeatherIcon symbol={h[2]} size={40} />
            <div className="v">{deg(h[1], s.unit)}</div>
            {hasPop && <div className="p">{h[5] >= 10 ? `${h[5]}%` : ''}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function windText(c: Current | null): string {
  if (!c || c.wind === null) return '–';
  if (c.windDir === 'C' || c.wind === 0) return 'Calm';
  return `${c.windDir ?? ''} ${Math.round(c.wind)} m/s`.trim();
}

function StatsCard({ current, today }: { current: Current | null; today: Day | undefined }) {
  return (
    <div className="card stats">
      <div className="stat">
        <Wind />
        <div className="v">{windText(current)}</div>
        <div className="l">Wind</div>
      </div>
      <div className="stat">
        <Drop />
        <div className="v">{current?.humidity != null ? `${current.humidity}%` : '–'}</div>
        <div className="l">Humidity</div>
      </div>
      <div className="stat">
        <Umbrella />
        <div className="v">{today ? `${today.pop}%` : '–'}</div>
        <div className="l">Rain chance</div>
      </div>
    </div>
  );
}

function DaysCard({ days, now, s }: { days: Day[]; now: number; s: Settings }) {
  const today = zagrebDate(now);
  return (
    <div className="card">
      <h3>7 days</h3>
      {days.map((d, i) => (
        <button
          type="button"
          className="day"
          key={d.date}
          onClick={() => openLayer('day', { day: i })}
          aria-label={`${dayShort(d.date, today)}: forecast by hour`}
        >
          <span>{dayShort(d.date, today)}</span>
          <WeatherIcon symbol={d.symbol} size={36} day />
          <Range lo={d.lo} hi={d.hi} unit={s.unit} />
          <RainChance pop={d.pop} />
        </button>
      ))}
    </div>
  );
}

export const Range = ({ lo, hi, unit }: { lo: number; hi: number; unit: Settings['unit'] }) => (
  <span className="range">
    <span className="lo">{deg(lo, unit)}</span>
    <span className="dash">–</span>
    <span className="hi">{deg(hi, unit)}</span>
  </span>
);

export function Credit({ className }: { className?: string }) {
  return (
    <div className={`credit ${className ?? ''}`}>
      Source: DHMZ /{' '}
      <a className="plain" href="https://meteo.hr" target="_blank" rel="noopener noreferrer">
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
        <div className="credit stale">
          Forecast from {zagrebDate(issued) === today ? '' : `${dayShort(zagrebDate(issued), today)} `}
          {timeLabel(issued, s.clock)}
        </div>
      )}
    </>
  );
}
