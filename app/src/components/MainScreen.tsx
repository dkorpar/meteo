import { Suspense } from 'react';
import { type PageDot, useMainScreen } from '../hooks/useMainScreen.ts';
import { cx } from '../lib/cx.ts';
import { themeVars } from '../lib/theme.ts';
import { Arrow, MapGlyph, Spinner } from './glyphs.tsx';
import { LocationView } from './LocationView.tsx';
import { lazyChunk } from './lazy.ts';

// Konsta stays out of the main bundle, so the Croatia page is a lazy chunk (preloaded by main.tsx)
const CroatiaTab = lazyChunk(() => import('./CroatiaTab.tsx').then(m => ({ default: m.CroatiaTab })));

export function MainScreen() {
  const m = useMainScreen();
  return (
    <div
      className={cx(
        'absolute inset-0 bg-(--bg) text-(--fg) transition-[background-color,color] duration-500',
        m.theme.light && 'light',
      )}
      style={themeVars(m.theme)}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_55%_at_15%_0%,var(--glow),transparent_70%)]" />
      <div
        ref={m.ptrRef}
        className={cx(
          'pointer-events-none absolute top-[calc(var(--k-safe-area-top)+14px)] left-1/2 z-1 -translate-x-1/2 rotate-(--turn) opacity-0',
          m.refreshing && 'animate-[spin_0.8s_linear_infinite]',
        )}
        aria-hidden={!m.refreshing}
        role="status"
      >
        <Spinner />
        {m.refreshing ? <span className="sr-only">Refreshing</span> : null}
      </div>
      <div
        ref={m.scrollRef}
        className="no-scrollbar absolute inset-0 touch-pan-y select-none overflow-y-auto overscroll-y-contain px-5 pt-[calc(var(--k-safe-area-top)+6px)] pb-[calc(var(--k-safe-area-bottom)+64px)]"
      >
        {m.croatia ? (
          <Suspense fallback={null}>
            <CroatiaTab />
          </Suspense>
        ) : (
          <LocationView page={m.page} code={m.code} />
        )}
      </div>
      <PagePill dots={m.dots} label={m.pagesLabel} onOpen={m.onOpenLocations} />
    </div>
  );
}

interface PillProps {
  dots: PageDot[];
  label: string;
  onOpen: () => void;
}

/** Page indicator pinned to the bottom; opens Locations */
function PagePill({ dots, label, onOpen }: PillProps) {
  return (
    // The ::before area makes the small pill easier to tap
    <button
      type="button"
      className="absolute bottom-[calc(var(--k-safe-area-bottom)+12px)] left-1/2 z-3 flex -translate-x-1/2 items-center gap-[7px] rounded-full bg-(--card) px-[11px] py-[7px] backdrop-blur-[14px] before:absolute before:-inset-x-3 before:-inset-y-2.5"
      onClick={onOpen}
      aria-label={label}
    >
      {dots.map(d => {
        const dim = d.current ? 'opacity-85' : 'opacity-35';
        if (d.kind === 'croatia') return <MapGlyph key={d.key} size={10} className={dim} />;
        if (d.kind === 'here') return <Arrow key={d.key} size={9} className={dim} />;
        return (
          <i
            key={d.key}
            className={cx(
              'size-1.5 rounded-full bg-current transition-opacity',
              d.current ? 'opacity-85' : 'opacity-28',
            )}
          />
        );
      })}
    </button>
  );
}
