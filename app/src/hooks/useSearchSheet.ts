import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { search } from '../lib/locations.ts';
import { addLocation, places } from '../state/places.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { loadLocation } from '../state/weather.ts';
import { useLocations } from './useLocations.ts';
import { useSheetDrag } from './useSheetDrag.ts';

const MAX_RESULTS = 80;

export function useSearchSheet() {
  const open = useStore(ui, u => isOpen(u, 'search'));
  const saved = useStore(places, p => p.saved);
  const { list } = useLocations();
  const [query, setQuery] = useState('');
  // Typing stays smooth while the list filters
  const deferred = useDeferredValue(query);

  // A fresh search each time the sheet opens
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setQuery('');
  }

  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    // Wait for the slide-in, otherwise iOS scrolls the page to the input
    const id = setTimeout(() => inputRef.current?.focus(), 300);
    return () => clearTimeout(id);
  }, [open]);

  const onClose = () => closeLayers('search');
  const sheetRef = useSheetDrag(onClose);
  const hits = list ? search(list, deferred) : [];
  const added = new Set(saved);

  return {
    open,
    onClose,
    sheetRef,
    inputRef,
    query,
    onQuery: setQuery,
    count: list ? `${hits.length} of ${list.length} locations` : 'Loading…',
    results: hits.slice(0, MAX_RESULTS).map(l => ({ ...l, added: added.has(l.code) })),
    onAdd: (code: string) => {
      addLocation(code);
      loadLocation(code);
      closeLayers('search', 'locations');
    },
  };
}
