import type { RefObject } from 'react';
import { useLocationCard } from '../hooks/useLocationCard.ts';
import { cx } from '../lib/cx.ts';
import { deg } from '../lib/format.ts';
import { PLACE_COND, PLACE_NAME, PLACE_ROW, PLACE_SUB } from './card.ts';
import { Arrow } from './glyphs.tsx';
import { WeatherIcon } from './WeatherIcon.tsx';

interface Props {
  page: string;
  code: string;
  selected: boolean;
  /** The swiped-open card of the panel */
  openRow: RefObject<HTMLElement | null>;
}

/** A location in the Locations panel, on its weather colour; swipe left or use Edit to delete */
export function LocationCard({ page, code, selected, openRow }: Props) {
  const m = useLocationCard(page, code, openRow);
  return (
    <div className={cx('relative mb-2.5 overflow-hidden rounded-xl', m.removable && 'bg-danger')}>
      {m.removable ? (
        <button
          type="button"
          className="absolute inset-y-0 right-0 w-[88px] font-semibold text-[15px] text-white"
          tabIndex={-1}
          onClick={m.onRemove}
        >
          Delete
        </button>
      ) : null}
      {/* biome-ignore lint/a11y/useSemanticElements: the card contains the Edit-mode remove button, and buttons can't nest */}
      <div
        ref={m.cardRef}
        className={cx(
          PLACE_ROW,
          'touch-pan-y transition-transform duration-200 ease-out',
          selected && 'shadow-[inset_0_0_0_2px_rgba(27,26,31,0.5)]',
          m.theme.light && 'light',
        )}
        style={{ background: m.theme.bg, color: m.theme.fg }}
        role="button"
        tabIndex={0}
        onClick={m.onChoose}
        onKeyDown={m.onKeyDown}
      >
        <div className="flex items-center">
          {m.removable ? (
            <button
              type="button"
              className={cx(
                'mr-2.5 size-6 flex-none rounded-full bg-danger p-0 text-[16px] text-white leading-6',
                m.editing ? 'block' : 'hidden',
              )}
              aria-label={m.removeLabel}
              onClick={m.onEditRemove}
            >
              −
            </button>
          ) : null}
          <div>
            <div className={PLACE_NAME}>
              {m.here ? <Arrow size={14} /> : null}
              {m.title}
            </div>
            <div className={PLACE_SUB}>{m.subtitle}</div>
            <div className={PLACE_COND}>{m.condition}</div>
          </div>
        </div>
        {m.summary ? (
          <div className="flex flex-col items-end text-right">
            <WeatherIcon className="-mt-1.5 -mr-1 size-11" symbol={m.summary.symbol} size={44} decorative />
            <div className="font-light text-[34px] leading-none tabular-nums">{deg(m.summary.temp, m.unit)}</div>
            {m.summary.today ? (
              <div className="mt-1 text-[12.5px] opacity-75">
                L {deg(m.summary.today.lo, m.unit)} · H {deg(m.summary.today.hi, m.unit)}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
