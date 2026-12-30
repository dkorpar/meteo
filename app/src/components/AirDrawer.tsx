import type { AirStation } from '../../../shared/types.ts';
import { useAirDrawer } from '../hooks/useAirDrawer.ts';
import { categoryOf, concLabel, POLLUTANTS, pollutantLabel, stationLine, stationTitle } from '../lib/air.ts';
import { cx } from '../lib/cx.ts';
import { GAUGE, GAUGE_ARCS, gaugeMarker, RING, RING_CIRC, ringOffset } from '../lib/gauge.ts';
import { themeVars } from '../lib/theme.ts';
import { AqiBadge } from './AqiBadge.tsx';
import { Sheet } from './Sheet.tsx';
import { SheetHeader } from './SheetHeader.tsx';

const WEATHER_BG = { bgIos: 'bg-(--bg)', bgMaterial: 'bg-(--bg)' };

/** Air quality of the selected location: gauge, pollutants, nearby stations */
export function AirDrawer() {
  const { open, onClose, sheetRef, theme, view } = useAirDrawer();
  return (
    <Sheet
      ref={sheetRef}
      id="airDrawer"
      label="Air quality"
      open={open}
      onClose={onClose}
      colors={WEATHER_BG}
      className={cx('flex h-[calc(100%-var(--k-safe-area-top)-44px)] flex-col text-(--fg)', theme.light && 'light')}
      style={themeVars(theme)}
    >
      {view ? (
        <>
          <SheetHeader title="Air quality" action="Done" onAction={onClose} plain />
          <div className="no-scrollbar -mx-5 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(var(--k-safe-area-bottom)+30px)]">
            <div className="pb-3 text-center">
              <AqiGauge aqi={view.station.aqi} />
              <b data-testid="air-station" className="mt-9 block font-semibold text-[15px]">
                {stationTitle(view.station)}
              </b>
              <small className="text-[13px] opacity-75">
                Mostly {pollutantLabel(view.station.main)} · {view.measured}
              </small>
            </div>
            <p data-testid="air-note" className="text-center text-[15px]">
              {categoryOf(view.station.aqi).note}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4 rounded-xl bg-(--card) px-3 py-4">
              {POLLUTANTS.map(({ key, label, name }) => {
                const v = view.station.p[key];
                return v ? (
                  <PollutantRing key={key} label={label} name={name} conc={v[0]} aqi={v[1]} grown={view.grown} />
                ) : null;
              })}
            </div>
            <Stations list={view.list} selected={view.station.id} notes={view.notes} onSelect={view.onSelect} />
            <div className="pt-4 text-center text-(--muted) text-[10.5px]">
              Air quality:{' '}
              <a href="https://iszz.azo.hr/iskzl/" target="_blank" rel="noopener noreferrer">
                iszz.azo.hr
              </a>{' '}
              (Ministry of Environmental Protection and Green Transition). Raw hourly data, not yet verified.
            </div>
          </div>
        </>
      ) : null}
    </Sheet>
  );
}

function AqiGauge({ aqi }: { aqi: number }) {
  const c = categoryOf(aqi);
  const [mx, my] = gaugeMarker(aqi);
  return (
    <div className="relative mx-auto" style={{ width: GAUGE.w, height: GAUGE.h }}>
      <svg width={GAUGE.w} height={GAUGE.h} viewBox={`0 0 ${GAUGE.w} ${GAUGE.h}`} aria-hidden="true">
        {GAUGE_ARCS.map(a => (
          <path
            key={a.name}
            d={a.d}
            fill="none"
            stroke={a.colour}
            strokeWidth={GAUGE.stroke}
            strokeLinecap={a.round ? 'round' : 'butt'}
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

interface RingProps {
  label: string;
  name: string;
  conc: number;
  aqi: number;
  grown: boolean;
}

function PollutantRing({ label, name, conc, aqi, grown }: RingProps) {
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
            strokeDasharray={RING_CIRC}
            strokeDashoffset={ringOffset(aqi, grown)}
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

interface StationsProps {
  list: AirStation[];
  selected: number;
  /** Why readings differ, for the kinds in the list */
  notes: string[];
  onSelect: (index: number) => void;
}

function Stations({ list, selected, notes, onSelect }: StationsProps) {
  return (
    <>
      <h3 className="caption mt-5 mb-1.5 text-(--muted)">{list.length > 1 ? 'Stations nearby' : 'Station'}</h3>
      {notes.length > 0 ? (
        <ul data-testid="air-why" className="mb-2 space-y-1 text-(--muted) text-[13px]">
          {notes.map(text => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      ) : null}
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
          onClick={() => onSelect(i)}
        >
          <AqiBadge aqi={s.aqi} size={30} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <b className="truncate font-semibold text-[15px]">{stationTitle(s)}</b>
              {i === 0 ? (
                <span
                  data-testid="air-primary"
                  className="flex-none rounded-full border border-(--line) px-1.5 py-px text-(--muted) text-[10.5px]"
                >
                  On the card
                </span>
              ) : null}
            </span>
            <small className="block text-[13px] opacity-75">{stationLine(s)}</small>
            <small className="block truncate text-(--muted) text-[12px]">{s.network}</small>
          </span>
        </button>
      ))}
    </>
  );
}
