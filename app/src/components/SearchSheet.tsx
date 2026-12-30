import { useSearchSheet } from '../hooks/useSearchSheet.ts';
import { SearchGlyph } from './glyphs.tsx';
import { Sheet } from './Sheet.tsx';
import { SheetHeader } from './SheetHeader.tsx';

/** Search over the 323 DHMZ locations; a tap adds and selects one */
export function SearchSheet() {
  const m = useSearchSheet();
  return (
    <Sheet
      ref={m.sheetRef}
      id="search"
      label="Add a location"
      open={m.open}
      onClose={m.onClose}
      className="flex h-[calc(100%-var(--k-safe-area-top)-40px)] flex-col text-ink"
    >
      <SheetHeader title="Add a location" action="Cancel" onAction={m.onClose} />
      <label className="mb-2 flex items-center gap-2 rounded-xl bg-well px-3 py-2.5">
        <SearchGlyph />
        <input
          ref={m.inputRef}
          type="search"
          value={m.query}
          onChange={e => m.onQuery(e.target.value)}
          placeholder="Search DHMZ locations"
          autoComplete="off"
          enterKeyHint="search"
          aria-label="Search DHMZ locations"
          className="flex-1 bg-transparent text-[16px] outline-none"
        />
      </label>
      <div className="mx-1 mt-0.5 mb-1.5 text-subtle text-[12px]">{m.count}</div>
      <div className="no-scrollbar -mx-5 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(var(--k-safe-area-bottom)+30px)]">
        {m.results.map(l => (
          <button
            type="button"
            data-testid="result"
            className="flex w-full items-center justify-between border-rule border-b px-1 py-[11px] text-left"
            key={l.code}
            onClick={() => m.onAdd(l.code)}
          >
            <span>
              <b className="block font-medium text-[16px]">{l.name}</b>
              <small className="text-[12.5px] text-subtle">{l.county}</small>
            </span>
            {l.added ? <span className="text-[13px] text-subtle">Added</span> : null}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
