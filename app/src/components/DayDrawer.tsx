import { useMemo } from 'react';
import { displayName } from '../../../shared/names.ts';
import { groupOf } from '../../../shared/symbols.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { daySteps, intervalLabel, stepIntervals, visibleDays } from '../lib/forecast.ts';
import { dateLong, dayLong, deg, stepLabel } from '../lib/format.ts';
import { LABEL, themeFor, themeVars } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, places, selectedPage } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { RainChance } from './glyphs.tsx';
import { Sheet } from './Sheet.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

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
    return { day, steps, intervals: stepIntervals(steps, file.steps) };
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
      className={theme.light ? 'light' : ''}
      style={themeVars(theme)}
    >
      {view && (
        <>
          <div className="panel-head">
            <h2>{dayLong(view.day.date, today)}</h2>
            <button type="button" className="textbtn" onClick={() => closeLayers('day')}>
              Done
            </button>
          </div>
          <div className="dsum">
            <WeatherIcon symbol={view.day.symbol} size={64} animated day decorative />
            <div>
              <b>{LABEL[groupOf(view.day.symbol)]}</b>
              <small>
                {view.day.date === today ? '' : `${dateLong(view.day.date)} · `}L {deg(view.day.lo, s.unit)} · H{' '}
                {deg(view.day.hi, s.unit)}
                {view.day.pop >= 10 ? ` · ${view.day.pop}% rain` : ''}
              </small>
            </div>
          </div>
          <div className="dnote">
            {intervalLabel(view.intervals)} · {displayName(code)}
          </div>
          <div className="steps">
            {view.steps.map(st => (
              <div className="step" key={st[0]}>
                <span className="tm">{stepLabel(st[0], s.clock)}</span>
                <WeatherIcon symbol={st[2]} size={36} />
                <span className="tv">{deg(st[1], s.unit)}</span>
                <RainChance pop={st[5]} />
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
