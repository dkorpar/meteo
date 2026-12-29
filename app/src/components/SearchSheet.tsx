import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { search, useLocations } from '../lib/locations.ts';
import { addLocation, places } from '../state/places.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { loadLocation } from '../state/weather.ts';
import { SearchGlyph } from './glyphs.tsx';
import { Sheet } from './Sheet.tsx';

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
    <Sheet id="search" label="Add a location" open={open} onClose={() => closeLayers('search')}>
      <div className="panel-head">
        <h2>Add a location</h2>
        <button type="button" className="textbtn" onClick={() => closeLayers('search')}>
          Cancel
        </button>
      </div>
      <label className="searchbox">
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
        />
      </label>
      <div className="count">{list ? `${hits.length} of ${list.length} locations` : 'Loading…'}</div>
      <div className="results">
        {hits.slice(0, MAX_RESULTS).map(l => (
          <button type="button" className="result" key={l.code} onClick={() => add(l.code)}>
            <span>
              <b>{l.name}</b>
              <small>{l.county}</small>
            </span>
            {p.saved.includes(l.code) && <span className="added">Added</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
