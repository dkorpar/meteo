import { useEffect, useMemo, useRef } from 'react';
import { displayName } from '../../../shared/names.ts';
import { groupOf, isNight } from '../../../shared/symbols.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { cx } from '../lib/cx.ts';
import { attachDrag } from '../lib/drag.ts';
import { currentIndex, levelsByArea, todayWarnings, visibleDays } from '../lib/forecast.ts';
import { deg } from '../lib/format.ts';
import { useLocation } from '../lib/locations.ts';
import { LABEL, themeFor } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { CROATIA, codeOf, HERE, pagesOf, places, removeLocation, select, selectedPage } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, openLayer, ui, updateUi } from '../state/ui.ts';
import { fileFor, forget, weather } from '../state/weather.ts';
import { CountyMap } from './CountyMap.tsx';
import { Arrow, Plus } from './glyphs.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

const DELETE_WIDTH = 88;
const CARD = 'relative flex w-full items-center justify-between rounded-xl px-4 py-3.5 text-left';

export function LocationsPanel() {
  const u = useStore(ui);
  const p = useStore(places);
  const open = isOpen(u, 'locations');
  const pages = pagesOf(p);
  const openRow = useRef<HTMLElement | null>(null);

  const remove = (code: string) => {
    removeLocation(code);
    const next = places.get();
    forget(pagesOf(next).map(k => codeOf(next, k)));
  };

  return (
    <section
      className={cx(
        'absolute inset-0 z-4 flex flex-col bg-paper px-4 pt-(--k-safe-area-top) text-ink transition-transform duration-[380ms] ease-sheet',
        !open && 'translate-y-full',
      )}
      aria-label="Locations"
      aria-hidden={!open}
      inert={!open}
    >
      <div className="mx-1 mt-3.5 mb-3 flex items-center justify-between">
        <h2 className="font-bold text-[30px]">Locations</h2>
        <div className="flex items-center gap-3">
          <button type="button" className={TEXT_BUTTON} onClick={() => updateUi({ editing: !u.editing })}>
            {u.editing ? 'Done' : 'Edit'}
          </button>
          <button
            type="button"
            className="grid size-9 place-items-center rounded-full bg-chip"
            onClick={() => openLayer('search')}
            aria-label="Add a location"
          >
            <Plus />
          </button>
          <button type="button" className={TEXT_BUTTON} onClick={() => closeLayers('locations')}>
            Close
          </button>
        </div>
      </div>
      <div className="no-scrollbar flex-1 select-none overflow-y-auto overscroll-contain pb-[calc(var(--k-safe-area-bottom)+30px)]">
        <CroatiaCard selected={selectedPage(p) === CROATIA} />
        {pages.map(k => (
          <LocationCard
            key={k}
            page={k}
            code={codeOf(p, k)}
            selected={k === selectedPage(p)}
            openRow={openRow}
            onRemove={remove}
          />
        ))}
        <p className="mt-1 text-center text-[#8a8c92] text-[12px]">
          Swipe a location left to delete it.
          {p.here ? '' : ' Allow location access to add “My location”.'}
        </p>
      </div>
    </section>
  );
}

const TEXT_BUTTON = 'py-1 font-semibold text-[16px]';

function CroatiaCard({ selected }: { selected: boolean }) {
  const w = useStore(weather);
  const now = useStore(clock);
  const u = useStore(ui);
  const levels = useMemo(() => levelsByArea(w.warnings ?? [], zagrebDate(now), now), [w.warnings, now]);
  const areas = Object.values(levels).filter(l => l > 1).length;
  const open = () => {
    if (!u.editing) openLayer('croatia', { croatiaDay: 0, croatiaCounty: null });
  };
  return (
    <div className="relative mb-2.5 overflow-hidden rounded-xl">
      <button
        type="button"
        data-testid="croatia"
        className={cx(CARD, 'bg-croatia text-white', selected && 'shadow-[inset_0_0_0_2px_rgba(255,255,255,0.55)]')}
        onClick={open}
      >
        <span>
          <span className={NAME}>Croatia</span>
          <span className={SUB}>Radar · Warnings</span>
          <span className={COND}>
            {areas ? `⚠︎ Warnings in ${areas} ${areas === 1 ? 'county' : 'counties'} today` : 'No warnings today'}
          </span>
        </span>
        {isOpen(u, 'locations') && (
          <CountyMap
            className="h-[70px] w-[92px] flex-none [&_path]:stroke-6 [&_path]:stroke-croatia"
            levels={levels}
          />
        )}
      </button>
    </div>
  );
}

const NAME = 'flex items-center gap-1.5 font-semibold text-[19px]';
const SUB = 'mt-0.5 block text-[12.5px] opacity-70';
const COND = 'mt-3.5 block text-[13px]';

interface CardProps {
  page: string;
  code: string;
  selected: boolean;
  openRow: React.MutableRefObject<HTMLElement | null>;
  onRemove: (code: string) => void;
}

function LocationCard({ page, code, selected, openRow, onRemove }: CardProps) {
  const w = useStore(weather);
  const now = useStore(clock);
  const s = useStore(settings);
  const u = useStore(ui);
  const loc = useLocation(code);
  const file = fileFor(w, code);
  const card = useRef<HTMLDivElement>(null);
  const removable = page !== HERE;
  const name = displayName(code);

  const view = useMemo(() => {
    if (!file) return null;
    const cur = file.steps[currentIndex(file.steps, now)];
    return { cur, today: visibleDays(file.days, now)[0], warn: todayWarnings(file.warnings, now).length > 0 };
  }, [file, now]);
  const theme = themeFor(view?.cur ? groupOf(view.cur[2]) : 'clear', view?.cur ? isNight(view.cur[2]) : false);

  useEffect(() => {
    const el = card.current;
    if (!el || !removable) return;
    let wasOpen = false;
    return attachDrag(el, {
      start: () => {
        wasOpen = el.style.transform !== '';
        return true;
      },
      move: d => {
        if (d.axis !== 'x') return 'ignore';
        const x = Math.min(0, Math.max(-100, (wasOpen ? -DELETE_WIDTH : 0) + d.dx));
        el.style.transition = 'none';
        el.style.transform = `translateX(${x}px)`;
        return 'claim';
      },
      end: d => {
        el.style.transition = '';
        const shouldOpen = wasOpen ? d.dx < 40 : d.dx < -44;
        el.style.transform = shouldOpen ? `translateX(${-DELETE_WIDTH}px)` : '';
        if (shouldOpen) {
          if (openRow.current && openRow.current !== el) openRow.current.style.transform = '';
          openRow.current = el;
        }
      },
    });
  }, [removable, openRow]);

  const choose = () => {
    if (u.editing) return;
    if (card.current?.style.transform) {
      card.current.style.transform = '';
      return;
    }
    select(page);
    closeLayers('locations');
  };

  return (
    <div className={cx('relative mb-2.5 overflow-hidden rounded-xl', removable && 'bg-danger')}>
      {removable && (
        <button
          type="button"
          className="absolute inset-y-0 right-0 w-[88px] font-semibold text-[15px] text-white"
          tabIndex={-1}
          onClick={() => onRemove(code)}
        >
          Delete
        </button>
      )}
      {/* biome-ignore lint/a11y/useSemanticElements: the card contains the Edit-mode remove button, and buttons can't nest */}
      <div
        ref={card}
        className={cx(
          CARD,
          'touch-pan-y transition-transform duration-200 ease-out',
          selected && 'shadow-[inset_0_0_0_2px_rgba(27,26,31,0.5)]',
          theme.light && 'light',
        )}
        style={{ background: theme.bg, color: theme.fg }}
        role="button"
        tabIndex={0}
        onClick={choose}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            choose();
          }
        }}
      >
        <div className="flex items-center">
          {removable && (
            <button
              type="button"
              className={cx(
                'mr-2.5 size-6 flex-none rounded-full bg-danger p-0 text-[16px] text-white leading-6',
                u.editing ? 'block' : 'hidden',
              )}
              aria-label={`Remove ${name}`}
              onClick={e => {
                e.stopPropagation();
                onRemove(code);
              }}
            >
              −
            </button>
          )}
          <div>
            <div className={NAME}>
              {page === HERE && <Arrow size={14} />}
              {page === HERE ? 'My location' : name}
            </div>
            <div className={SUB}>
              {page === HERE ? `${name} · ` : ''}
              {loc?.county ?? ''}
            </div>
            <div className={COND}>
              {view?.cur ? LABEL[groupOf(view.cur[2])] : '–'}
              {view?.warn ? ' · ⚠︎ warning' : ''}
            </div>
          </div>
        </div>
        {view?.cur && (
          <div className="flex flex-col items-end text-right">
            <WeatherIcon className="-mt-1.5 -mr-1 size-11" symbol={view.cur[2]} size={44} decorative />
            <div className="font-light text-[34px] leading-none tabular-nums">{deg(view.cur[1], s.unit)}</div>
            {view.today && (
              <div className="mt-1 text-[12.5px] opacity-75">
                L {deg(view.today.lo, s.unit)} · H {deg(view.today.hi, s.unit)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
