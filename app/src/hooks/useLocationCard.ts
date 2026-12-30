import { type KeyboardEvent, type MouseEvent, type RefObject, useRef } from 'react';
import { displayName } from '../../../shared/names.ts';
import { groupOf } from '../../../shared/symbols.ts';
import { LABEL, themeForSymbol } from '../lib/theme.ts';
import { placeSummary } from '../lib/views.ts';
import { clock } from '../state/clock.ts';
import { HERE, removeLocation, select } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, ui } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { useDrag } from './useDrag.ts';
import { useLocation } from './useLocations.ts';

const DELETE_WIDTH = 88;

/** One card in the Locations panel; swipe it left to show Delete. */
export function useLocationCard(page: string, code: string, openRow: RefObject<HTMLElement | null>) {
  const file = useStore(weather, w => fileFor(w, code));
  const now = useStore(clock);
  const unit = useStore(settings, s => s.unit);
  const editing = useStore(ui, u => u.editing);
  const place = useLocation(code);
  const cardRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const here = page === HERE;
  const removable = !here;
  const name = displayName(code);
  const summary = file ? placeSummary(file, now) : null;

  useDrag(
    cardRef,
    {
      start: () => {
        wasOpen.current = cardRef.current?.style.transform !== '';
        return true;
      },
      move: d => {
        const el = cardRef.current;
        if (!el || d.axis !== 'x') return 'ignore';
        const x = Math.min(0, Math.max(-100, (wasOpen.current ? -DELETE_WIDTH : 0) + d.dx));
        el.style.transition = 'none';
        el.style.transform = `translateX(${x}px)`;
        return 'claim';
      },
      end: d => {
        const el = cardRef.current;
        if (!el) return;
        el.style.transition = '';
        const shouldOpen = wasOpen.current ? d.dx < 40 : d.dx < -44;
        el.style.transform = shouldOpen ? `translateX(${-DELETE_WIDTH}px)` : '';
        if (!shouldOpen) return;
        if (openRow.current && openRow.current !== el) openRow.current.style.transform = '';
        openRow.current = el;
      },
    },
    removable,
  );

  const onChoose = () => {
    if (editing) return;
    const el = cardRef.current;
    // A tap on a swiped-open card closes it
    if (el?.style.transform) {
      el.style.transform = '';
      return;
    }
    select(page);
    closeLayers('locations');
  };

  return {
    cardRef,
    removable,
    editing,
    here,
    title: here ? 'My location' : name,
    subtitle: `${here ? `${name} · ` : ''}${place?.county ?? ''}`,
    condition: `${summary ? LABEL[groupOf(summary.symbol)] : '–'}${summary?.warning ? ' · ⚠︎ warning' : ''}`,
    summary,
    theme: themeForSymbol(summary?.symbol),
    unit,
    removeLabel: `Remove ${name}`,
    onRemove: () => removeLocation(code),
    /** The Edit-mode button inside the card; not also a tap on the card */
    onEditRemove: (e: MouseEvent) => {
      e.stopPropagation();
      removeLocation(code);
    },
    onChoose,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      onChoose();
    },
  };
}
