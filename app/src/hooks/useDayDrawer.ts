import { groupOf } from '../../../shared/symbols.ts';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { dayCharts } from '../lib/charts.ts';
import { dayForecast } from '../lib/day.ts';
import { dayLong } from '../lib/format.ts';
import { themeFor } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, places, selectedPage } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { useLocation } from './useLocations.ts';
import { useReducedMotion } from './useReducedMotion.ts';
import { useSheetDrag } from './useSheetDrag.ts';
import { useWidth } from './useWidth.ts';

/** Card padding: 16 px on each side */
const CARD_PADDING = 32;

export function useDayDrawer() {
  const opened = useStore(ui, u => isOpen(u, 'day'));
  const index = useStore(ui, u => u.day);
  const code = useStore(places, p => codeOf(p, selectedPage(p)));
  const file = useStore(weather, w => fileFor(w, code));
  const now = useStore(clock);
  const { unit, clock: clockFormat } = useStore(settings);
  const place = useLocation(code);
  const reduceMotion = useReducedMotion();
  const onClose = () => closeLayers('day');
  const sheetRef = useSheetDrag(onClose);
  const [chartsRef, width] = useWidth(340);
  const view = file ? dayForecast(file, index, now, place) : null;

  return {
    open: opened && !!view,
    onClose,
    sheetRef,
    theme: themeFor(view ? groupOf(view.day.symbol) : 'clear', false),
    view:
      file && view
        ? {
            ...view,
            title: dayLong(view.day.date, zagrebDate(now)),
            charts: dayCharts(view.day.date, view.steps, file.steps, width - CARD_PADDING),
            chartsRef,
            now,
            county: place?.county,
            unit,
            clock: clockFormat,
            reduceMotion,
          }
        : null,
  };
}
