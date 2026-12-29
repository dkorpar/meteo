import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { groupOf, isNight } from '../../../shared/symbols.ts';
import { attachDrag } from '../lib/drag.ts';
import { currentIndex } from '../lib/forecast.ts';
import { themeFor, themeVars } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, HERE, pagesOf, places, select, selectedPage } from '../state/places.ts';
import { useStore } from '../state/store.ts';
import { fileFor, weather } from '../state/weather.ts';
import { Arrow, Spinner } from './glyphs.tsx';
import { LocationView } from './LocationView.tsx';
import { useReducedMotion } from './WeatherIcon.tsx';

const SWIPE = 60;
const PULL = 64;
const PULL_MAX = 100;
const MIN_SPIN_MS = 400;

interface Props {
  onRefresh: () => Promise<void>;
}

export function MainScreen({ onRefresh }: Props) {
  const p = useStore(places);
  const w = useStore(weather);
  const now = useStore(clock);
  const reduce = useReducedMotion();
  const pages = pagesOf(p);
  const page = selectedPage(p);
  const code = codeOf(p, page);
  const file = fileFor(w, code);

  const current = file?.steps[currentIndex(file.steps, now)];
  const theme = themeFor(current ? groupOf(current[2]) : 'clear', current ? isNight(current[2]) : false);

  useEffect(() => {
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.bg);
  }, [theme.bg]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const ptrRef = useRef<HTMLDivElement>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Latest values for the gesture handlers, which are attached once
  const live = useRef({ pages, page, reduce, refreshing, onRefresh });
  live.current = { pages, page, reduce, refreshing, onRefresh };

  useEffect(() => {
    const el = scrollRef.current;
    const ptr = ptrRef.current;
    if (!el || !ptr) return;
    let startTop = 0;
    let inHours = false;

    const setPull = (y: number, animate: boolean) => {
      const t = animate && !live.current.reduce ? 'transform .25s ease-out' : 'none';
      el.style.transition = t;
      el.style.transform = y ? `translateY(${y}px)` : '';
      ptr.style.transition = animate ? 'opacity .25s' : 'none';
      ptr.style.opacity = String(Math.min(1, y / PULL));
      ptr.style.setProperty('--turn', `${(y / PULL) * 270}deg`);
    };

    const slideTo = (dir: 1 | -1) => {
      const { pages: list, page: cur, reduce: noMotion } = live.current;
      const next = list[list.indexOf(cur) + dir];
      if (!next) {
        el.style.transition = 'transform .2s ease-out';
        el.style.transform = '';
        return;
      }
      if (noMotion) {
        el.style.transform = '';
        select(next);
        el.scrollTop = 0;
        return;
      }
      el.style.transition = 'transform .16s ease-in, opacity .16s ease-in';
      el.style.transform = `translateX(${-dir * 60}px)`;
      el.style.opacity = '0';
      setTimeout(() => {
        flushSync(() => select(next));
        el.scrollTop = 0;
        el.style.transition = 'none';
        el.style.transform = `translateX(${dir * 60}px)`;
        el.getBoundingClientRect();
        el.style.transition = 'transform .22s ease-out, opacity .22s ease-out';
        el.style.transform = '';
        el.style.opacity = '';
      }, 160);
    };

    const detach = attachDrag(el, {
      start: d => {
        startTop = el.scrollTop;
        inHours = !!d.target?.closest('.hours');
        return !live.current.refreshing;
      },
      move: d => {
        if (d.axis === 'x') {
          if (inHours || live.current.pages.length < 2) return 'ignore';
          el.style.transition = 'none';
          el.style.transform = `translateX(${d.dx * 0.35}px)`;
          return 'claim';
        }
        // Pull to refresh only from the very top, and only downwards
        if (startTop > 0 || d.dy <= 0) return 'ignore';
        setPull(Math.min(PULL_MAX, d.dy * 0.5), false);
        return 'claim';
      },
      end: d => {
        if (d.axis === 'x') {
          if (Math.abs(d.dx) > SWIPE) slideTo(d.dx < 0 ? 1 : -1);
          else {
            el.style.transition = 'transform .2s ease-out';
            el.style.transform = '';
          }
          return;
        }
        if (Math.min(PULL_MAX, d.dy * 0.5) < PULL) {
          setPull(0, true);
          return;
        }
        setPull(PULL * 0.75, true);
        setRefreshing(true);
        const started = Date.now();
        live.current
          .onRefresh()
          .catch(() => {})
          .then(() => new Promise(r => setTimeout(r, Math.max(0, MIN_SPIN_MS - (Date.now() - started)))))
          .then(() => {
            setRefreshing(false);
            setPull(0, true);
          });
      },
    });

    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.layer-open') || (e.target as Element | null)?.closest('input')) return;
      if (e.key === 'ArrowLeft') slideTo(-1);
      if (e.key === 'ArrowRight') slideTo(1);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      detach();
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className={`main${theme.light ? ' light' : ''}`} style={themeVars(theme)}>
      <div className="glow" />
      <div ref={ptrRef} className={`ptr${refreshing ? ' spinning' : ''}`} aria-hidden={!refreshing} role="status">
        <Spinner />
        {refreshing && <span className="sr-only">Refreshing</span>}
      </div>
      <div ref={scrollRef} className="scroll">
        <LocationView page={page} code={code} />
      </div>
      {pages.length > 1 && (
        <div className="pager" aria-hidden="true">
          {pages.map(k =>
            k === HERE ? (
              <Arrow key={k} size={9} className={k === page ? 'on' : ''} />
            ) : (
              <i key={k} className={k === page ? 'on' : ''} />
            ),
          )}
        </div>
      )}
    </div>
  );
}
