import { groupOf } from '../../../shared/symbols.ts';
import { useDayDrawer } from '../hooks/useDayDrawer.ts';
import { cx } from '../lib/cx.ts';
import { deg } from '../lib/format.ts';
import { LABEL, themeVars } from '../lib/theme.ts';
import { AlertCard } from './AlertCard.tsx';
import { CARD, PAD } from './card.ts';
import { DayCharts } from './DayCharts.tsx';
import { Sheet } from './Sheet.tsx';
import { SheetHeader } from './SheetHeader.tsx';
import { Strip } from './Strip.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

const WEATHER_BG = { bgIos: 'bg-(--bg)', bgMaterial: 'bg-(--bg)' };

/** One day's steps, warnings and charts */
export function DayDrawer() {
  const { open, onClose, sheetRef, theme, view } = useDayDrawer();
  return (
    <Sheet
      ref={sheetRef}
      id="dayDrawer"
      label="Day forecast"
      open={open}
      onClose={onClose}
      colors={WEATHER_BG}
      className={cx('flex h-[calc(100%-var(--k-safe-area-top)-44px)] flex-col text-(--fg)', theme.light && 'light')}
      style={themeVars(theme)}
    >
      {view ? (
        <>
          <SheetHeader title={view.title} action="Done" onAction={onClose} plain />
          {/* Only the handle and the header stay; everything below scrolls */}
          <div className="no-scrollbar -mx-5 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(var(--k-safe-area-bottom)+30px)]">
            <div className="flex items-center gap-2.5 pb-1">
              <WeatherIcon
                symbol={view.day.symbol}
                size={64}
                animated
                reduceMotion={view.reduceMotion}
                day
                decorative
              />
              <div>
                <b className="block font-semibold text-[17px]">{LABEL[groupOf(view.day.symbol)]}</b>
                <small data-testid="day-hl" className="text-[14px] tabular-nums opacity-75">
                  L {deg(view.day.lo, view.unit)} · H {deg(view.day.hi, view.unit)}
                  {view.day.pop >= 10 ? ` · ${view.day.pop}% rain` : ''}
                </small>
              </div>
            </div>
            {view.warnings.map(w => (
              <AlertCard
                key={`${w.type}${w.onset}`}
                warning={w}
                now={view.now}
                clock={view.clock}
                county={view.county}
              />
            ))}
            <div className={cx(CARD, PAD)}>
              <Strip items={view.items} rainLine={view.rainLine} unit={view.unit} clock={view.clock} />
            </div>
            <DayCharts ref={view.chartsRef} charts={view.charts} unit={view.unit} clock={view.clock} />
          </div>
        </>
      ) : null}
    </Sheet>
  );
}
