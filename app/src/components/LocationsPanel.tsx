import { useEffect, useMemo, useRef } from 'react';
import { displayName } from '../../../shared/names.ts';
import { groupOf, isNight } from '../../../shared/symbols.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { attachDrag } from '../lib/drag.ts';
import { currentIndex, levelsByArea, todayWarnings, visibleDays } from '../lib/forecast.ts';
import { deg } from '../lib/format.ts';
import { useLocation } from '../lib/locations.ts';
import { LABEL, themeFor } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, HERE, pagesOf, places, removeLocation, select, selectedPage } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, openLayer, ui, updateUi } from '../state/ui.ts';
import { fileFor, forget, weather } from '../state/weather.ts';
import { CountyMap } from './CountyMap.tsx';
import { Arrow, Plus } from './glyphs.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

const DELETE_WIDTH = 88;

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
      className={`cities${open ? ' open' : ''}${u.editing ? ' editing' : ''}`}
      aria-label="Locations"
      aria-hidden={!open}
      inert={!open}
    >
      <div className="panel-head">
        <h2>Locations</h2>
        <div className="actions">
          <button type="button" className="textbtn" onClick={() => updateUi({ editing: !u.editing })}>
            {u.editing ? 'Done' : 'Edit'}
          </button>
          <button type="button" className="roundbtn" onClick={() => openLayer('search')} aria-label="Add a location">
            <Plus />
          </button>
          <button type="button" className="textbtn" onClick={() => closeLayers('locations')}>
            Close
          </button>
        </div>
      </div>
      <div className="list">
        <CroatiaCard />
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
        <p className="hint">
          Swipe a location left to delete it.
          {p.here ? '' : ' Allow location access to add “My location”.'}
        </p>
      </div>
    </section>
  );
}

function CroatiaCard() {
  const w = useStore(weather);
  const now = useStore(clock);
  const u = useStore(ui);
  const levels = useMemo(() => levelsByArea(w.warnings ?? [], zagrebDate(now), now), [w.warnings, now]);
  const areas = Object.values(levels).filter(l => l > 1).length;
  const open = () => {
    if (!u.editing) openLayer('croatia', { croatiaDay: 0, croatiaCounty: null });
  };
  return (
    <div className="rowwrap fixed">
      <button type="button" className="city croatia" onClick={open}>
        <span>
          <span className="nm">Croatia</span>
          <span className="sub">Radar · Warnings</span>
          <span className="cd">
            {areas ? `⚠︎ Warnings in ${areas} ${areas === 1 ? 'county' : 'counties'} today` : 'No warnings today'}
          </span>
        </span>
        {isOpen(u, 'locations') && <CountyMap className="mini" levels={levels} />}
      </button>
    </div>
  );
}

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
    <div className={`rowwrap${removable ? '' : ' fixed'}`}>
      {removable && (
        <button type="button" className="del" tabIndex={-1} onClick={() => onRemove(code)}>
          Delete
        </button>
      )}
      {/* biome-ignore lint/a11y/useSemanticElements: the card contains the Edit-mode remove button, and buttons can't nest */}
      <div
        ref={card}
        className={`city${selected ? ' sel' : ''}${theme.light ? ' lightbg' : ''}`}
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
        <div className="left">
          {removable && (
            <button
              type="button"
              className="rm"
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
            <div className="nm">
              {page === HERE && <Arrow size={14} />}
              {page === HERE ? 'My location' : name}
            </div>
            <div className="sub">
              {page === HERE ? `${name} · ` : ''}
              {loc?.county ?? ''}
            </div>
            <div className="cd">
              {view?.cur ? LABEL[groupOf(view.cur[2])] : '–'}
              {view?.warn ? ' · ⚠︎ warning' : ''}
            </div>
          </div>
        </div>
        {view?.cur && (
          <div className="right">
            <WeatherIcon symbol={view.cur[2]} size={44} decorative />
            <div className="tp">{deg(view.cur[1], s.unit)}</div>
            {view.today && (
              <div className="hlr">
                L {deg(view.today.lo, s.unit)} · H {deg(view.today.hi, s.unit)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
