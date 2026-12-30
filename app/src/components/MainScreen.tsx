import { Suspense, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { groupOf, isNight } from '../../../shared/symbols.ts';
import { cx } from '../lib/cx.ts';
import { attachDrag } from '../lib/drag.ts';
import { nowValues } from '../lib/forecast.ts';
import { lazyChunk } from '../lib/lazy.ts';
import { PAPER_THEME, themeFor, themeVars } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { CROATIA, codeOf, HERE, places, select, selectedPage, swipePagesOf } from '../state/places.ts';
import { useStore } from '../state/store.ts';
import { openLayer, ui } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { Arrow, MapGlyph, Spinner } from './glyphs.tsx';
import { LocationView } from './LocationView.tsx';
import { useReducedMotion } from './WeatherIcon.tsx';

// Konsta stays out of the main bundle, so the Croatia page is a lazy chunk fetched soon after launch
const loadCroatia = () => import('./CroatiaPage.tsx');
const CroatiaTab = lazyChunk(() => loadCroatia().then(m => ({ default: m.CroatiaTab })));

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
  const pages = swipePagesOf(p);
  const page = selectedPage(p);
  const croatia = page === CROATIA;
  const code = codeOf(p, page);
  const file = croatia ? undefined : fileFor(w, code);

  // The background follows the hero: the own station's weather when it reports one
  const symbol = file ? nowValues(file, now)?.symbol : undefined;
  const theme = croatia ? PAPER_THEME : themeFor(symbol ? groupOf(symbol) : 'clear', symbol ? isNight(symbol) : false);

  useEffect(() => {
    const id = setTimeout(() => loadCroatia().catch(() => {}), 1500);
    return () => clearTimeout(id);
  }, []);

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
        inHours = !!d.target?.closest('[data-hours]');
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
      if (ui.get().open.length || (e.target as Element | null)?.closest('input')) return;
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
    <div
      className={cx(
        'absolute inset-0 bg-(--bg) text-(--fg) transition-[background-color,color] duration-500',
        theme.light && 'light',
      )}
      style={themeVars(theme)}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_55%_at_15%_0%,var(--glow),transparent_70%)]" />
      <div
        ref={ptrRef}
        className={cx(
          'pointer-events-none absolute top-[calc(var(--k-safe-area-top)+14px)] left-1/2 z-1 -translate-x-1/2 rotate-(--turn) opacity-0',
          refreshing && 'animate-[spin_0.8s_linear_infinite]',
        )}
        aria-hidden={!refreshing}
        role="status"
      >
        <Spinner />
        {refreshing && <span className="sr-only">Refreshing</span>}
      </div>
      <div
        ref={scrollRef}
        className="no-scrollbar absolute inset-0 touch-pan-y select-none overflow-y-auto overscroll-y-contain px-5 pt-[calc(var(--k-safe-area-top)+6px)] pb-[calc(var(--k-safe-area-bottom)+64px)]"
      >
        {croatia ? (
          <Suspense fallback={null}>
            <CroatiaTab />
          </Suspense>
        ) : (
          <LocationView page={page} code={code} />
        )}
      </div>
      {/* The ::before area makes the small pill easier to tap */}
      <button
        type="button"
        className="absolute bottom-[calc(var(--k-safe-area-bottom)+12px)] left-1/2 z-3 flex -translate-x-1/2 items-center gap-[7px] rounded-full bg-(--card) px-[11px] py-[7px] backdrop-blur-[14px] before:absolute before:-inset-x-3 before:-inset-y-2.5"
        onClick={() => openLayer('locations')}
        aria-label={`Locations, page ${pages.indexOf(page) + 1} of ${pages.length}`}
      >
        {pages.map(k => {
          const dim = k === page ? 'opacity-85' : 'opacity-35';
          if (k === CROATIA) return <MapGlyph key={k} size={10} className={dim} />;
          if (k === HERE) return <Arrow key={k} size={9} className={dim} />;
          return (
            <i
              key={k}
              className={cx(
                'size-1.5 rounded-full bg-current transition-opacity',
                k === page ? 'opacity-85' : 'opacity-28',
              )}
            />
          );
        })}
      </button>
    </div>
  );
}
