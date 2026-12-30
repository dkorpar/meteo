// Loaded on demand (Requirement 12.5).
import { KonstaProvider, Segmented, SegmentedButton } from 'konsta/react';
import { useMemo, useState } from 'react';
import type { Warning } from '../../../shared/types.ts';
import { addDays, zagrebDate } from '../../../shared/zagreb-time.ts';
import { cx } from '../lib/cx.ts';
import { levelsByArea, warningsOn } from '../lib/forecast.ts';
import { dayLong, windowLabel } from '../lib/format.ts';
import { useLocations } from '../lib/locations.ts';
import { platform } from '../lib/platform.ts';
import { LEVEL } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui, updateUi } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { CountyMap } from './CountyMap.tsx';
import { Back, MapGlyph } from './glyphs.tsx';
import { Credit, TopBar } from './LocationView.tsx';

const RADAR = 'https://vrijeme.hr/anim_kompozit.gif';
const PANEL = 'mb-3 rounded-xl bg-white p-3.5';
const PANEL_TITLE = 'caption mb-2.5 flex justify-between text-subtle';
const RADAR_BOX = 'block min-h-[200px] w-full rounded-lg bg-[#dde3ea]';
const ROW = 'flex w-full items-center gap-2.5 border-[#ecebe5] border-t py-[9px] text-left text-[14px]';
const DOT = 'size-2.5 flex-none rounded-full';

export default function CroatiaPage() {
  return (
    <KonstaProvider theme={platform}>
      <Croatia />
    </KonstaProvider>
  );
}

/** The Croatia page as the first page of the main screen */
export function CroatiaTab() {
  return (
    <KonstaProvider theme={platform}>
      <TopBar icon={<MapGlyph size={14} />} name="Croatia" />
      <div className="mt-3">
        <CroatiaPanels />
      </div>
    </KonstaProvider>
  );
}
function Croatia() {
  const u = useStore(ui);
  return (
    <section
      className={cx(
        'absolute inset-0 z-6 flex flex-col bg-paper pt-(--k-safe-area-top) text-ink transition-transform duration-350 ease-sheet',
        !isOpen(u, 'croatia') && 'translate-x-full',
      )}
      aria-label="Croatia"
    >
      <div className="px-4">
        <button
          type="button"
          className="flex items-center gap-1 pt-3.5 pb-1 font-medium text-[16px]"
          onClick={() => closeLayers('croatia')}
        >
          <Back />
          {isOpen(u, 'locations') ? 'Locations' : 'Back'}
        </button>
        <h2 className="mx-1 mt-0.5 mb-2.5 font-bold text-[30px]">Croatia</h2>
      </div>
      <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(var(--k-safe-area-bottom)+30px)]">
        <CroatiaPanels />
      </div>
    </section>
  );
}
/** Radar, county warnings map and list, credit */
function CroatiaPanels() {
  const u = useStore(ui);
  const w = useStore(weather);
  const now = useStore(clock);
  const s = useStore(settings);
  const locations = useLocations();
  const [radarFailed, setRadarFailed] = useState(false);
  // Reload the radar each time the page opens, so the animation is current
  const [radarKey] = useState(() => Math.floor(Date.now() / 300_000));
  const today = zagrebDate(now);
  const dates = [today, addDays(today, 1), addDays(today, 2)];
  const date = dates[u.croatiaDay] ?? today;
  const county = u.croatiaCounty;
  const countyNames = useMemo(() => {
    const names: Record<string, string> = {};
    for (const l of locations ?? []) names[l.area] = l.county;
    return names;
  }, [locations]);
  const { levels, list } = useMemo(() => {
    const all = warningsOn(w.warnings ?? [], date, now);
    return {
      levels: levelsByArea(w.warnings ?? [], date, now),
      list: (county ? all.filter(x => x.area === county) : all).sort((a, b) => b.level - a.level || a.onset - b.onset),
    };
  }, [w.warnings, date, now, county]);
  const pick = (emma: string) => updateUi({ croatiaCounty: county === emma ? null : emma });
  return (
    <>
      <div className={PANEL}>
        <h3 className={PANEL_TITLE}>
          <span>Precipitation radar</span>
          <span>DHMZ</span>
        </h3>
        {radarFailed ? (
          <div className={cx(RADAR_BOX, 'grid place-items-center text-[14px] text-subtle')}>
            Radar is unavailable right now.
          </div>
        ) : (
          <img
            className={cx(RADAR_BOX, 'h-auto object-contain')}
            src={`${RADAR}?t=${radarKey}`}
            width={720}
            height={751}
            alt="Animated precipitation radar composite for Croatia"
            onError={() => setRadarFailed(true)}
          />
        )}
      </div>
      <div className={PANEL}>
        <h3 className={PANEL_TITLE}>
          <span>Weather warnings</span>
          <span>DHMZ</span>
        </h3>
        <Segmented strong className="mb-3" role="tablist">
          {dates.map((d, i) => (
            <SegmentedButton
              key={d}
              role="tab"
              active={i === u.croatiaDay}
              aria-selected={i === u.croatiaDay}
              onClick={() => updateUi({ croatiaDay: i })}
            >
              {dayLong(d, today)}
            </SegmentedButton>
          ))}
        </Segmented>
        <CountyMap
          className="block h-auto w-full [&_path[data-on]]:stroke-3 [&_path[data-on]]:stroke-ink [&_path]:cursor-pointer [&_path]:stroke-[1.6] [&_path]:stroke-white [&_path]:transition-opacity [&_path]:[stroke-linejoin:round]"
          levels={levels}
          selected={county}
          onSelect={pick}
        />
        <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[#55565b] text-[12px]">
          {([1, 2, 3, 4] as const).map(l => (
            <span key={l}>
              <i
                className="mr-[5px] inline-block size-2.5 rounded-[3px] align-[-1px]"
                style={{ background: LEVEL[l].colour }}
              />
              {LEVEL[l].name}
            </span>
          ))}
        </div>
        <div className="mt-3">
          {county && (
            <div className={cx(ROW, 'justify-between border-t-0')}>
              <b>{countyNames[county] ?? county}</b>
              <button
                type="button"
                className="py-1 font-semibold text-[14px]"
                onClick={() => updateUi({ croatiaCounty: null })}
              >
                Show all
              </button>
            </div>
          )}
          {list.length ? (
            list.map(x => (
              <WarningItem
                key={`${x.area}${x.type}${x.onset}${x.level}`}
                w={x}
                name={countyNames[x.area]}
                now={now}
                today={date}
                clock={s.clock}
                onPick={pick}
              />
            ))
          ) : (
            <div className={ROW}>
              <i className={DOT} style={{ background: LEVEL[1].colour }} />
              <div>No warnings{county ? ' for this county' : ''}</div>
            </div>
          )}
        </div>
      </div>
      <Credit className="text-subtle" />
    </>
  );
}
interface ItemProps {
  w: Warning;
  name: string | undefined;
  now: number;
  today: string;
  clock: '24' | '12';
  onPick: (emma: string) => void;
}

function WarningItem({ w, name, now, today, clock, onPick }: ItemProps) {
  return (
    <button type="button" className={ROW} onClick={() => onPick(w.area)}>
      <i className={DOT} style={{ background: LEVEL[w.level].colour }} />
      <span>
        <b>
          {LEVEL[w.level].name} · {w.type}
        </b>
        <small className="block text-subtle text-[12px]">
          {name ?? w.area} · {windowLabel(w.onset, w.expires, now, clock, today)}
        </small>
      </span>
    </button>
  );
}
