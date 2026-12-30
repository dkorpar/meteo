import { useMemo } from 'react';
import { groupOf } from '../../../shared/symbols.ts';
import { addDays, dayStart, zagrebDate } from '../../../shared/zagreb-time.ts';
import { cx } from '../lib/cx.ts';
import { daySteps, nowValues, visibleDays, warningsOn, withNow } from '../lib/forecast.ts';
import { dayLong, deg } from '../lib/format.ts';
import { useLocation } from '../lib/locations.ts';
import { stripItems } from '../lib/strip.ts';
import { LABEL, themeFor, themeVars } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, places, selectedPage } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { AlertCard } from './AlertCard.tsx';
import { CARD, PAD } from './card.ts';
import { DayCharts } from './DayCharts.tsx';
import { Sheet, SheetHeader } from './Sheet.tsx';
import { Strip } from './Strip.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

const WEATHER_BG = { bgIos: 'bg-(--bg)', bgMaterial: 'bg-(--bg)' };

export function DayDrawer() {
  const u = useStore(ui);
  const p = useStore(places);
  const w = useStore(weather);
  const now = useStore(clock);
  const s = useStore(settings);
  const code = codeOf(p, selectedPage(p));
  const file = fileFor(w, code);
  const place = useLocation(code);
  const view = useMemo(() => {
    if (!file) return null;
    const visible = visibleDays(file.days, now)[u.day];
    if (!visible) return null;
    const isToday = visible.date === zagrebDate(now);
    // Today starts with the hero values, like the hourly card
    const current = isToday ? nowValues(file, now) : null;
    const day = isToday ? withNow(visible, current?.temp) : visible;
    const steps = daySteps(file.steps, day.date, now);
    return {
      day,
      steps,
      // CAP covers today, tomorrow and the day after; later days have none
      warnings: warningsOn(file.warnings, day.date, now),
      items: stripItems(steps, now, dayStart(addDays(day.date, 1)) - 1, place, current),
    };
  }, [file, now, u.day, place]);
  const open = isOpen(u, 'day') && !!view;
  const theme = themeFor(view ? groupOf(view.day.symbol) : 'clear', false);
  const today = zagrebDate(now);
  return (
    <Sheet
      id="dayDrawer"
      label="Day forecast"
      open={open}
      onClose={() => closeLayers('day')}
      colors={WEATHER_BG}
      className={cx('flex h-[calc(100%-var(--k-safe-area-top)-44px)] flex-col text-(--fg)', theme.light && 'light')}
      style={themeVars(theme)}
    >
      {view && file && (
        <>
          <SheetHeader title={dayLong(view.day.date, today)} action="Done" onAction={() => closeLayers('day')} plain />
          {/* Only the handle and the header stay; everything below scrolls */}
          <div className="no-scrollbar -mx-5 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(var(--k-safe-area-bottom)+30px)]">
            <div className="flex items-center gap-2.5 pb-1">
              <WeatherIcon symbol={view.day.symbol} size={64} animated day decorative />
              <div>
                <b className="block font-semibold text-[17px]">{LABEL[groupOf(view.day.symbol)]}</b>
                <small data-testid="day-hl" className="text-[14px] tabular-nums opacity-75">
                  L {deg(view.day.lo, s.unit)} · H {deg(view.day.hi, s.unit)}
                  {view.day.pop >= 10 ? ` · ${view.day.pop}% rain` : ''}
                </small>
              </div>
            </div>
            {view.warnings.map(wn => (
              <AlertCard key={`${wn.type}${wn.onset}`} warning={wn} now={now} s={s} county={place?.county} />
            ))}
            <div className={cx(CARD, PAD)}>
              <Strip items={view.items} s={s} />
            </div>
            <DayCharts date={view.day.date} steps={view.steps} all={file.steps} s={s} />
          </div>
        </>
      )}
    </Sheet>
  );
}
