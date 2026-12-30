import { useEffect, useMemo, useState } from 'react';
import { aqiFraction } from '../../../shared/aqi.ts';
import { groupOf, isNight } from '../../../shared/symbols.ts';
import type { AirStation } from '../../../shared/types.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import {
  CATEGORIES,
  categoryOf,
  concLabel,
  KIND_WHY,
  POLLUTANTS,
  pollutantLabel,
  primaryAir,
  stationLine,
  stationTitle,
} from '../lib/air.ts';
import { cx } from '../lib/cx.ts';
import { currentIndex } from '../lib/forecast.ts';
import { timeLabel } from '../lib/format.ts';
import { themeFor, themeVars } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, places, selectedPage } from '../state/places.ts';
import { type Settings, settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui, updateUi } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { AqiBadge } from './AirBadge.tsx';
import { Sheet, SheetHeader } from './Sheet.tsx';

const WEATHER_BG = { bgIos: 'bg-(--bg)', bgMaterial: 'bg-(--bg)' };

export function AirDrawer() {
  const u = useStore(ui);
  const p = useStore(places);
  const w = useStore(weather);
  const now = useStore(clock);
  const s = useStore(settings);
  const file = fileFor(w, codeOf(p, selectedPage(p)));
  const view = useMemo(() => {
    if (!file || !primaryAir(file, now)) return null;
    const list = file.air ?? [];
    const current = file.steps[currentIndex(file.steps, now)];
    return { list, current };
  }, [file, now]);
  const open = isOpen(u, 'air') && !!view;
  const station = view ? (view.list[u.airStation] ?? view.list[0]) : undefined;
  const theme = themeFor(
    view?.current ? groupOf(view.current[2]) : 'clear',
    view?.current ? isNight(view.current[2]) : false,
  );

  // Rings grow from 0 once the sheet opens
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (!open) {
      setGrown(false);
      return;
    }
    const id = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(id);
  }, [open]);

  return (
    <Sheet
      id="airDrawer"
      label="Air quality"
      open={open}
      onClose={() => closeLayers('air')}
      colors={WEATHER_BG}
      className={cx('flex h-[calc(100%-var(--k-safe-area-top)-44px)] flex-col text-(--fg)', theme.light && 'light')}
      style={themeVars(theme)}
    >
      {view && station && (
        <>
          <SheetHeader title="Air quality" action="Done" onAction={() => closeLayers('air')} plain />
          <div className="no-scrollbar -mx-5 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(var(--k-safe-area-bottom)+30px)]">
            <div className="pb-3 text-center">
              <AqiGauge aqi={station.aqi} />
              <b data-testid="air-station" className="mt-9 block font-semibold text-[15px]">
                {stationTitle(station)}
              </b>
              <small className="text-[13px] opacity-75">
                Mostly {pollutantLabel(station.main)} · {measured(station.t, now, s.clock)}
              </small>
            </div>
            <p data-testid="air-note" className="text-center text-[15px]">
              {categoryOf(station.aqi).note}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4 rounded-xl bg-(--card) px-3 py-4">
              {POLLUTANTS.map(({ key, label, name }) => {
                const v = station.p[key];
                return v ? (
                  <PollutantRing key={key} label={label} name={name} conc={v[0]} aqi={v[1]} grown={grown} />
                ) : null;
              })}
            </div>
            <Stations list={view.list} selected={station.id} />
            <div className="pt-4 text-center text-(--muted) text-[10.5px]">
              Air quality:{' '}
              <a href="https://iszz.azo.hr/iskzl/" target="_blank" rel="noopener noreferrer">
                iszz.azo.hr
              </a>{' '}
              (Ministry of Environmental Protection and Green Transition). Raw hourly data, not yet verified.
            </div>
          </div>
        </>
      )}
    </Sheet>
  );
}

function measured(t: number, now: number, clockSetting: Settings['clock']): string {
  const time = timeLabel(t, clockSetting);
  return zagrebDate(t) === zagrebDate(now) ? `Measured at ${time}` : `Measured yesterday at ${time}`;
}

// Half circle from the left (0) to the right (500), one equal arc per category
const G = { w: 220, h: 122, cx: 110, cy: 112, r: 92, stroke: 14 };
const GAP = 0.012;
const point = (f: number, r = G.r) => {
  const a = Math.PI * (1 - f);
  return [G.cx + r * Math.cos(a), G.cy - r * Math.sin(a)] as const;
};
const arc = (from: number, to: number) => {
  const [x0, y0] = point(from);
  const [x1, y1] = point(to);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${G.r} ${G.r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
};

function AqiGauge({ aqi }: { aqi: number }) {
  const c = categoryOf(aqi);
  const [mx, my] = point(aqiFraction(aqi));
  return (
    <div className="relative mx-auto" style={{ width: G.w, height: G.h }}>
      <svg width={G.w} height={G.h} viewBox={`0 0 ${G.w} ${G.h}`} aria-hidden="true">
        {CATEGORIES.map((cat, i) => (
          <path
            key={cat.name}
            d={arc(i / 6 + (i ? GAP : 0), (i + 1) / 6 - (i < 5 ? GAP : 0))}
            fill="none"
            stroke={cat.colour}
            strokeWidth={G.stroke}
            strokeLinecap={i === 0 || i === 5 ? 'round' : 'butt'}
          />
        ))}
        <circle cx={mx} cy={my} r={10} fill={c.colour} stroke="#fff" strokeWidth={3.5} />
      </svg>
      <div
        data-testid="air-aqi"
        className="absolute inset-x-0 bottom-1 font-light text-[46px] leading-none tabular-nums"
      >
        {aqi}
      </div>
      {/* Below the arc: the long category names are wider than its opening */}
      <div
        data-testid="air-gauge-category"
        className="absolute inset-x-[-40px] top-full mt-1.5 font-semibold text-[16px]"
      >
        {c.name}
      </div>
    </div>
  );
}

const RING = { size: 66, r: 28, stroke: 6 };
const CIRC = 2 * Math.PI * RING.r;

function PollutantRing({
  label,
  name,
  conc,
  aqi,
  grown,
}: {
  label: string;
  name: string;
  conc: number;
  aqi: number;
  grown: boolean;
}) {
  const c = categoryOf(aqi);
  const mid = RING.size / 2;
  return (
    <div data-testid="ring" data-pollutant={label} className="text-center" title={name}>
      <div className="relative mx-auto" style={{ width: RING.size, height: RING.size }}>
        <svg width={RING.size} height={RING.size} aria-hidden="true">
          <circle cx={mid} cy={mid} r={RING.r} fill="none" stroke="var(--line)" strokeWidth={RING.stroke} />
          <circle
            className="transition-[stroke-dashoffset] duration-500 ease-out"
            cx={mid}
            cy={mid}
            r={RING.r}
            fill="none"
            stroke={c.colour}
            strokeWidth={RING.stroke}
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={grown ? CIRC * (1 - Math.max(0.02, aqiFraction(aqi))) : CIRC}
            transform={`rotate(-90 ${mid} ${mid})`}
          />
        </svg>
        <div className="absolute inset-0 grid place-content-center leading-none">
          <b className="font-semibold text-[16px] tabular-nums">{concLabel(conc)}</b>
          <small className="mt-0.5 text-(--muted) text-[9.5px]">µg/m³</small>
        </div>
      </div>
      <div className="mt-1.5 font-semibold text-[13px]">{label}</div>
      <div data-testid="ring-category" className="text-(--muted) text-[11.5px]">
        {c.short}
      </div>
    </div>
  );
}

function Stations({ list, selected }: { list: AirStation[]; selected: number }) {
  const kinds = new Set(list.map(s => s.kind));
  return (
    <>
      <h3 className="caption mt-5 mb-1.5 text-(--muted)">{list.length > 1 ? 'Stations nearby' : 'Station'}</h3>
      {list.length > 1 && (
        <ul data-testid="air-why" className="mb-2 space-y-1 text-(--muted) text-[13px]">
          {KIND_WHY.filter(k => kinds.has(k.kind)).map(k => (
            <li key={k.kind ?? 'none'}>{k.text}</li>
          ))}
        </ul>
      )}
      {list.map((s, i) => (
        <button
          type="button"
          data-testid="air-row"
          aria-pressed={s.id === selected}
          className={cx(
            'flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left',
            s.id === selected && 'bg-(--card)',
          )}
          key={s.id}
          onClick={() => updateUi({ airStation: i })}
        >
          <AqiBadge aqi={s.aqi} size={30} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <b className="truncate font-semibold text-[15px]">{stationTitle(s)}</b>
              {i === 0 && (
                <span
                  data-testid="air-primary"
                  className="flex-none rounded-full border border-(--line) px-1.5 py-px text-(--muted) text-[10.5px]"
                >
                  On the card
                </span>
              )}
            </span>
            <small className="block text-[13px] opacity-75">{stationLine(s)}</small>
            <small className="block truncate text-(--muted) text-[12px]">{s.network}</small>
          </span>
        </button>
      ))}
    </>
  );
}
