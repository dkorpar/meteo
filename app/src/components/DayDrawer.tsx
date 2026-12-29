import { useMemo } from 'react';
import { groupOf } from '../../../shared/symbols.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { cx } from '../lib/cx.ts';
import { daySteps, visibleDays } from '../lib/forecast.ts';
import { dayLong, deg, stepLabel } from '../lib/format.ts';
import { LABEL, themeFor, themeVars } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, places, selectedPage } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { RainChance } from './glyphs.tsx';
import { Sheet, SheetHeader } from './Sheet.tsx';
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
  const view = useMemo(() => {
    if (!file) return null;
    const day = visibleDays(file.days, now)[u.day];
    if (!day) return null;
    const steps = daySteps(file.steps, day.date, now);
    return { day, steps };
  }, [file, now, u.day]);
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
      {view && (
        <>
          <SheetHeader title={dayLong(view.day.date, today)} action="Done" onAction={() => closeLayers('day')} plain />
          <div data-grab className="flex items-center gap-2.5 pb-3">
            <WeatherIcon symbol={view.day.symbol} size={64} animated day decorative />
            <div>
              <b className="block font-semibold text-[17px]">{LABEL[groupOf(view.day.symbol)]}</b>
              <small className="text-[14px] tabular-nums opacity-75">
                L {deg(view.day.lo, s.unit)} · H {deg(view.day.hi, s.unit)}
                {view.day.pop >= 10 ? ` · ${view.day.pop}% rain` : ''}
              </small>
            </div>
          </div>
          <div className="no-scrollbar -mx-5 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(var(--k-safe-area-bottom)+30px)]">
            {view.steps.map(st => (
              <div
                className="grid grid-cols-[64px_40px_1fr_70px] items-center gap-x-2.5 border-(--line) border-t py-1 text-[16px] first:border-t-0"
                key={st[0]}
              >
                <span className="tabular-nums opacity-70">{stepLabel(st[0], s.clock)}</span>
                <WeatherIcon symbol={st[2]} size={36} />
                <span className="font-medium tabular-nums">{deg(st[1], s.unit)}</span>
                <RainChance pop={st[5]} />
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
