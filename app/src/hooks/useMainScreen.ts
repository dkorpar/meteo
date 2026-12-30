import { useEffect } from 'react';
import { nowValues } from '../lib/forecast.ts';
import { PAPER_THEME, themeForSymbol } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { CROATIA, codeOf, HERE, places, selectedPage, swipePagesOf } from '../state/places.ts';
import { useStore } from '../state/store.ts';
import { openLayer } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { usePageGestures } from './usePageGestures.ts';

export interface PageDot {
  key: string;
  kind: 'croatia' | 'here' | 'place';
  current: boolean;
}

export function useMainScreen() {
  const p = useStore(places);
  const now = useStore(clock);
  const pages = swipePagesOf(p);
  const page = selectedPage(p);
  const croatia = page === CROATIA;
  const code = codeOf(p, page);
  const file = useStore(weather, w => (croatia ? undefined : fileFor(w, code)));
  // The background follows the hero: the own station's weather when it reports one
  const theme = croatia ? PAPER_THEME : themeForSymbol(file ? nowValues(file, now)?.symbol : undefined);

  useEffect(() => {
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.bg);
  }, [theme.bg]);

  const gestures = usePageGestures(pages, page);

  return {
    ...gestures,
    theme,
    croatia,
    page,
    code,
    dots: pages.map(
      (k): PageDot => ({
        key: k,
        kind: k === CROATIA ? 'croatia' : k === HERE ? 'here' : 'place',
        current: k === page,
      }),
    ),
    pagesLabel: `Locations, page ${pages.indexOf(page) + 1} of ${pages.length}`,
    onOpenLocations: () => openLayer('locations'),
  };
}
