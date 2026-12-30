import { useEffect, useState } from 'react';
import { kindNotes, primaryAir } from '../lib/air.ts';
import { currentSymbol } from '../lib/forecast.ts';
import { measuredLabel } from '../lib/format.ts';
import { themeForSymbol } from '../lib/theme.ts';
import { clock } from '../state/clock.ts';
import { codeOf, places, selectedPage } from '../state/places.ts';
import { settings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui, updateUi } from '../state/ui.ts';
import { fileFor, weather } from '../state/weather.ts';
import { useSheetDrag } from './useSheetDrag.ts';

/** True one frame after `open`, so the pollutant rings grow from 0 each time the sheet opens */
function useGrown(open: boolean): boolean {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => setGrown(true));
    return () => {
      cancelAnimationFrame(id);
      setGrown(false);
    };
  }, [open]);
  return grown;
}

export function useAirDrawer() {
  const opened = useStore(ui, u => isOpen(u, 'air'));
  const index = useStore(ui, u => u.airStation);
  const code = useStore(places, p => codeOf(p, selectedPage(p)));
  const file = useStore(weather, w => fileFor(w, code));
  const now = useStore(clock);
  const clockFormat = useStore(settings, s => s.clock);
  // Only with a recent reading, like the card that opens it
  const list = file && primaryAir(file, now) ? (file.air ?? []) : null;
  const station = list ? (list[index] ?? list[0]) : undefined;
  const open = opened && !!station;
  const onClose = () => closeLayers('air');
  const sheetRef = useSheetDrag(onClose);
  const grown = useGrown(open);

  return {
    open,
    onClose,
    sheetRef,
    theme: themeForSymbol(file ? currentSymbol(file, now) : undefined),
    view:
      list && station
        ? {
            station,
            list,
            measured: measuredLabel(station.t, now, clockFormat),
            notes: list.length > 1 ? kindNotes(list) : [],
            grown,
            onSelect: (airStation: number) => updateUi({ airStation }),
          }
        : null,
  };
}
