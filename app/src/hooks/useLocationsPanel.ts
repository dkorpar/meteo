import { useRef } from 'react';
import { zagrebDate } from '../../../shared/zagreb-time.ts';
import { levelsByArea } from '../lib/forecast.ts';
import { clock } from '../state/clock.ts';
import { CROATIA, codeOf, pagesOf, places, selectedPage } from '../state/places.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, openLayer, ui, updateUi } from '../state/ui.ts';
import { weather } from '../state/weather.ts';
import { useCounties } from './useLocations.ts';

export function useLocationsPanel() {
  const open = useStore(ui, u => isOpen(u, 'locations'));
  const editing = useStore(ui, u => u.editing);
  const p = useStore(places);
  const warnings = useStore(weather, w => w.warnings);
  const now = useStore(clock);
  // Loaded on the first opening, not at launch
  const counties = useCounties(open);
  // The swiped-open row, closed when another one opens
  const openRow = useRef<HTMLElement | null>(null);
  const page = selectedPage(p);
  const levels = levelsByArea(warnings ?? [], zagrebDate(now), now);
  let areas = 0;
  for (const level of Object.values(levels)) if (level > 1) areas++;

  return {
    open,
    editing,
    onToggleEdit: () => updateUi({ editing: !editing }),
    onAdd: () => openLayer('search'),
    onClose: () => closeLayers('locations'),
    croatia: {
      selected: page === CROATIA,
      summary: areas ? `⚠︎ Warnings in ${areas} ${areas === 1 ? 'county' : 'counties'} today` : 'No warnings today',
      // The map is drawn only while the panel is open
      map: open ? counties : null,
      levels,
      onOpen: () => {
        if (!editing) openLayer('croatia', { croatiaDay: 0, croatiaCounty: null });
      },
    },
    cards: pagesOf(p).map(k => ({ page: k, code: codeOf(p, k), selected: k === page })),
    openRow,
    hint: p.here
      ? 'Swipe a location left to delete it.'
      : 'Swipe a location left to delete it. Allow location access to add “My location”.',
  };
}
