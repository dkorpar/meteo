import type { CountyMap as CountyData } from '../../../shared/types.ts';
import { useLocationsPanel } from '../hooks/useLocationsPanel.ts';
import { cx } from '../lib/cx.ts';
import { CountyMap } from './CountyMap.tsx';
import { PLACE_COND, PLACE_NAME, PLACE_ROW, PLACE_SUB } from './card.ts';
import { Plus } from './glyphs.tsx';
import { LocationCard } from './LocationCard.tsx';

const TEXT_BUTTON = 'py-1 font-semibold text-[16px]';

/** Croatia, My location and the saved locations; slides up from the bottom */
export function LocationsPanel() {
  const m = useLocationsPanel();
  return (
    <section
      className={cx(
        'absolute inset-0 z-4 flex flex-col bg-paper px-4 pt-(--k-safe-area-top) text-ink transition-transform duration-[380ms] ease-sheet',
        !m.open && 'translate-y-full',
      )}
      aria-label="Locations"
      aria-hidden={!m.open}
      inert={!m.open}
    >
      <div className="mx-1 mt-3.5 mb-3 flex items-center justify-between">
        <h2 className="font-bold text-[30px]">Locations</h2>
        <div className="flex items-center gap-3">
          <button type="button" className={TEXT_BUTTON} onClick={m.onToggleEdit}>
            {m.editing ? 'Done' : 'Edit'}
          </button>
          <button
            type="button"
            className="grid size-9 place-items-center rounded-full bg-chip"
            onClick={m.onAdd}
            aria-label="Add a location"
          >
            <Plus />
          </button>
          <button type="button" className={TEXT_BUTTON} onClick={m.onClose}>
            Close
          </button>
        </div>
      </div>
      <div className="no-scrollbar flex-1 select-none overflow-y-auto overscroll-contain pb-[calc(var(--k-safe-area-bottom)+30px)]">
        <CroatiaCard {...m.croatia} />
        {m.cards.map(c => (
          <LocationCard key={c.page} page={c.page} code={c.code} selected={c.selected} openRow={m.openRow} />
        ))}
        <p className="mt-1 text-center text-[#8a8c92] text-[12px]">{m.hint}</p>
      </div>
    </section>
  );
}

interface CroatiaProps {
  selected: boolean;
  summary: string;
  /** Outlines; null while the panel is closed or loading */
  map: CountyData | null;
  levels: Record<string, number>;
  onOpen: () => void;
}

function CroatiaCard({ selected, summary, map, levels, onOpen }: CroatiaProps) {
  return (
    <div className="relative mb-2.5 overflow-hidden rounded-xl">
      <button
        type="button"
        data-testid="croatia"
        className={cx(
          PLACE_ROW,
          'bg-croatia text-white',
          selected && 'shadow-[inset_0_0_0_2px_rgba(255,255,255,0.55)]',
        )}
        onClick={onOpen}
      >
        <span>
          <span className={PLACE_NAME}>Croatia</span>
          <span className={PLACE_SUB}>Radar · Warnings</span>
          <span className={PLACE_COND}>{summary}</span>
        </span>
        <CountyMap
          className="h-[70px] w-[92px] flex-none [&_path]:stroke-6 [&_path]:stroke-croatia"
          map={map}
          levels={levels}
        />
      </button>
    </div>
  );
}
