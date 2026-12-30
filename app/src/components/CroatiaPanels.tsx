import { Segmented, SegmentedButton } from 'konsta/react';
import type { WarningLevel } from '../../../shared/types.ts';
import { useCroatiaPanels } from '../hooks/useCroatiaPanels.ts';
import { cx } from '../lib/cx.ts';
import { LEVEL } from '../lib/theme.ts';
import { CountyMap } from './CountyMap.tsx';
import { Credit } from './Credit.tsx';

const PANEL = 'mb-3 rounded-xl bg-white p-3.5';
const PANEL_TITLE = 'caption mb-2.5 flex justify-between text-subtle';
const RADAR_BOX = 'block min-h-[200px] w-full rounded-lg bg-[#dde3ea]';
const ROW = 'flex w-full items-center gap-2.5 border-[#ecebe5] border-t py-[9px] text-left text-[14px]';
const DOT = 'size-2.5 flex-none rounded-full';
const LEGEND = [1, 2, 3, 4] as const;

/** Radar, county warnings map and list, credit */
export function CroatiaPanels() {
  const m = useCroatiaPanels();
  return (
    <>
      <div className={PANEL}>
        <h3 className={PANEL_TITLE}>
          <span>Precipitation radar</span>
          <span>DHMZ</span>
        </h3>
        {m.radar.failed ? (
          <div className={cx(RADAR_BOX, 'grid place-items-center text-[14px] text-subtle')}>
            Radar is unavailable right now.
          </div>
        ) : (
          <img
            className={cx(RADAR_BOX, 'h-auto object-contain')}
            src={m.radar.src}
            width={720}
            height={751}
            alt="Animated precipitation radar composite for Croatia"
            onError={m.radar.onError}
          />
        )}
      </div>
      <div className={PANEL}>
        <h3 className={PANEL_TITLE}>
          <span>Weather warnings</span>
          <span>DHMZ</span>
        </h3>
        <Segmented strong className="mb-3" role="tablist">
          {m.days.map((d, i) => (
            <SegmentedButton
              key={d.date}
              role="tab"
              active={d.active}
              aria-selected={d.active}
              onClick={() => m.onDay(i)}
            >
              {d.label}
            </SegmentedButton>
          ))}
        </Segmented>
        <CountyMap
          className="block h-auto w-full [&_path[data-on]]:stroke-3 [&_path[data-on]]:stroke-ink [&_path]:cursor-pointer [&_path]:stroke-[1.6] [&_path]:stroke-white [&_path]:transition-opacity [&_path]:[stroke-linejoin:round]"
          map={m.map}
          levels={m.levels}
          selected={m.county}
          onSelect={m.onPick}
        />
        <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[#55565b] text-[12px]">
          {LEGEND.map(l => (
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
          {m.countyName !== null ? (
            <div className={cx(ROW, 'justify-between border-t-0')}>
              <b>{m.countyName}</b>
              <button type="button" className="py-1 font-semibold text-[14px]" onClick={m.onShowAll}>
                Show all
              </button>
            </div>
          ) : null}
          {m.warnings.length ? (
            m.warnings.map(({ key, ...w }) => <WarningItem key={key} {...w} onPick={m.onPick} />)
          ) : (
            <div className={ROW}>
              <i className={DOT} style={{ background: LEVEL[1].colour }} />
              <div>{m.empty}</div>
            </div>
          )}
        </div>
      </div>
      <Credit className="text-subtle" />
    </>
  );
}

interface ItemProps {
  area: string;
  level: WarningLevel;
  type: string;
  /** County name */
  place: string;
  /** Time window, e.g. "until 23:59" */
  when: string;
  onPick: (area: string) => void;
}

function WarningItem({ area, level, type, place, when, onPick }: ItemProps) {
  return (
    <button type="button" className={ROW} onClick={() => onPick(area)}>
      <i className={DOT} style={{ background: LEVEL[level].colour }} />
      <span>
        <b>
          {LEVEL[level].name} · {type}
        </b>
        <small className="block text-subtle text-[12px]">
          {place} · {when}
        </small>
      </span>
    </button>
  );
}
