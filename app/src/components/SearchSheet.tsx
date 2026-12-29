import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { search, useLocations } from '../lib/locations.ts';
import { addLocation, places } from '../state/places.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { loadLocation } from '../state/weather.ts';
import { SearchGlyph } from './glyphs.tsx';
import { Sheet, SheetHeader } from './Sheet.tsx';

const MAX_RESULTS = 80;

export function SearchSheet() {
  const u = useStore(ui);
  const p = useStore(places);
  const open = isOpen(u, 'search');
  const list = useLocations();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    // Wait for the slide-in, otherwise iOS scrolls the page to the input
    const id = setTimeout(() => input.current?.focus(), 300);
    return () => clearTimeout(id);
  }, [open]);

  const hits = list ? search(list, deferred) : [];

  const add = (code: string) => {
    addLocation(code);
    loadLocation(code);
    closeLayers('search', 'locations');
  };

  return (
    <Sheet
      id="search"
      label="Add a location"
      open={open}
      onClose={() => closeLayers('search')}
      className="flex h-[calc(100%-var(--k-safe-area-top)-40px)] flex-col text-ink"
    >
      <SheetHeader title="Add a location" action="Cancel" onAction={() => closeLayers('search')} />
      <label className="mb-2 flex items-center gap-2 rounded-xl bg-well px-3 py-2.5">
        <SearchGlyph />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search DHMZ locations"
          autoComplete="off"
          enterKeyHint="search"
          aria-label="Search DHMZ locations"
          className="flex-1 bg-transparent text-[16px] outline-none"
        />
      </label>
      <div className="mx-1 mt-0.5 mb-1.5 text-subtle text-[12px]">
        {list ? `${hits.length} of ${list.length} locations` : 'Loading…'}
      </div>
      <div className="no-scrollbar -mx-5 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(var(--k-safe-area-bottom)+30px)]">
        {hits.slice(0, MAX_RESULTS).map(l => (
          <button
            type="button"
            data-testid="result"
            className="flex w-full items-center justify-between border-rule border-b px-1 py-[11px] text-left"
            key={l.code}
            onClick={() => add(l.code)}
          >
            <span>
              <b className="block font-medium text-[16px]">{l.name}</b>
              <small className="text-[12.5px] text-subtle">{l.county}</small>
            </span>
            {p.saved.includes(l.code) && <span className="text-[13px] text-subtle">Added</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
