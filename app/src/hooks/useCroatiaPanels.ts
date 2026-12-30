import { useState } from 'react';
import { addDays, zagrebDate } from '../../../shared/zagreb-time.ts';
import { areaWarnings, levelsByArea } from '../lib/forecast.ts';
import { dayLong, windowLabel } from '../lib/format.ts';
import { clock } from '../state/clock.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { ui, updateUi } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { useCounties, useLocations } from './useLocations.ts';

const RADAR = 'https://vrijeme.hr/anim_kompozit.gif';

/** Radar, county warnings map and list */
export function useCroatiaPanels() {
  const dayIndex = useStore(ui, u => u.croatiaDay);
  const county = useStore(ui, u => u.croatiaCounty);
  const warnings = useStore(weather, w => w.warnings) ?? [];
  const now = useStore(clock);
  const clockFormat = useStore(settings, s => s.clock);
  const { countyByArea } = useLocations();
  const map = useCounties();
  const [radarFailed, setRadarFailed] = useState(false);
  // A new URL each time the page mounts (5-minute buckets), so the animation is current
  const [radarKey] = useState(() => Math.floor(Date.now() / 300_000));
  const today = zagrebDate(now);
  const dates = [today, addDays(today, 1), addDays(today, 2)];
  const date = dates[dayIndex] ?? today;

  return {
    radar: { src: `${RADAR}?t=${radarKey}`, failed: radarFailed, onError: () => setRadarFailed(true) },
    days: dates.map((d, i) => ({ date: d, label: dayLong(d, today), active: i === dayIndex })),
    onDay: (croatiaDay: number) => updateUi({ croatiaDay }),
    map,
    levels: levelsByArea(warnings, date, now),
    county,
    countyName: county ? (countyByArea.get(county) ?? county) : null,
    onPick: (area: string) => updateUi({ croatiaCounty: county === area ? null : area }),
    onShowAll: () => updateUi({ croatiaCounty: null }),
    warnings: areaWarnings(warnings, date, now, county).map(w => ({
      key: `${w.area}${w.type}${w.onset}${w.level}`,
      area: w.area,
      level: w.level,
      type: w.type,
      place: countyByArea.get(w.area) ?? w.area,
      when: windowLabel(w.onset, w.expires, now, clockFormat, date),
    })),
    empty: county ? 'No warnings for this county' : 'No warnings',
  };
}
