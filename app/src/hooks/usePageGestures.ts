// Main screen gestures: swipe or arrow keys between pages, pull down at the top to refresh.
import { useEffect, useEffectEvent, useRef, useTransition } from 'react';
import { flushSync } from 'react-dom';
import { refreshShown } from '../state/app.ts';
import { select } from '../state/places.ts';
import { ui } from '../state/ui.ts';
import { useDrag } from './useDrag.ts';
import { useReducedMotion } from './useReducedMotion.ts';

const SWIPE = 60;
const PULL = 64;
const PULL_MAX = 100;
const MIN_SPIN_MS = 400;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export function usePageGestures(pages: string[], page: string) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const ptrRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [refreshing, startRefresh] = useTransition();
  const drag = useRef({ startTop: 0, inHours: false });

  // Per-frame values go straight to the DOM, not through state
  const setPull = (y: number, animate: boolean) => {
    const el = scrollRef.current;
    const ptr = ptrRef.current;
    if (!el || !ptr) return;
    el.style.transition = animate && !reduce ? 'transform .25s ease-out' : 'none';
    el.style.transform = y ? `translateY(${y}px)` : '';
    ptr.style.transition = animate ? 'opacity .25s' : 'none';
    ptr.style.opacity = String(Math.min(1, y / PULL));
    ptr.style.setProperty('--turn', `${(y / PULL) * 270}deg`);
  };

  const snapBack = (el: HTMLElement) => {
    el.style.transition = 'transform .2s ease-out';
    el.style.transform = '';
  };

  const slideTo = (dir: 1 | -1) => {
    const el = scrollRef.current;
    if (!el) return;
    const next = pages[pages.indexOf(page) + dir];
    if (!next) {
      snapBack(el);
      return;
    }
    if (reduce) {
      el.style.transform = '';
      select(next);
      el.scrollTop = 0;
      return;
    }
    el.style.transition = 'transform .16s ease-in, opacity .16s ease-in';
    el.style.transform = `translateX(${-dir * 60}px)`;
    el.style.opacity = '0';
    setTimeout(() => {
      // The new page must be in the DOM before it slides in from the other side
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

  const refresh = () => {
    setPull(PULL * 0.75, true);
    startRefresh(async () => {
      const started = Date.now();
      await refreshShown().catch(() => {});
      await sleep(Math.max(0, MIN_SPIN_MS - (Date.now() - started)));
      setPull(0, true);
    });
  };

  useDrag(scrollRef, {
    start: d => {
      drag.current = { startTop: scrollRef.current?.scrollTop ?? 0, inHours: !!d.target?.closest('[data-hours]') };
      return !refreshing;
    },
    move: d => {
      const el = scrollRef.current;
      if (!el) return 'ignore';
      if (d.axis === 'x') {
        if (drag.current.inHours || pages.length < 2) return 'ignore';
        el.style.transition = 'none';
        el.style.transform = `translateX(${d.dx * 0.35}px)`;
        return 'claim';
      }
      // Pull to refresh only from the very top, and only downwards
      if (drag.current.startTop > 0 || d.dy <= 0) return 'ignore';
      setPull(Math.min(PULL_MAX, d.dy * 0.5), false);
      return 'claim';
    },
    end: d => {
      const el = scrollRef.current;
      if (!el) return;
      if (d.axis === 'x') {
        if (Math.abs(d.dx) > SWIPE) slideTo(d.dx < 0 ? 1 : -1);
        else snapBack(el);
        return;
      }
      if (Math.min(PULL_MAX, d.dy * 0.5) < PULL) setPull(0, true);
      else refresh();
    },
  });

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (ui.get().open.length || (e.target as Element | null)?.closest('input')) return;
    if (e.key === 'ArrowLeft') slideTo(-1);
    if (e.key === 'ArrowRight') slideTo(1);
  });
  useEffect(() => {
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return { scrollRef, ptrRef, refreshing };
}
