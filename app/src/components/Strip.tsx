import { deg, hourLabel, timeLabel } from '../lib/format.ts';
import type { StripItem } from '../lib/strip.ts';
import type { Settings } from '../state/settings.ts';
import { WeatherIcon } from './WeatherIcon.tsx';

const base = import.meta.env.BASE_URL;
const COLUMN = 'flex-[0_0_58px] snap-start text-center';
const TIME = 'whitespace-nowrap text-(--muted) text-[12px]';
const ICON = 'mx-auto mt-1 mb-0.5 size-10';

interface Props {
  items: StripItem[];
  s: Settings;
}

/** Sideways row of steps (time, icon, temperature, rain %) with sunrise and sunset columns */
export function Strip({ items, s }: Props) {
  // Reserve the rain line only when some step has one, so the card stays evenly padded
  const hasPop = items.some(i => i.kind === 'step' && i.pop >= 10);
  return (
    // No touch-pan-x here: it would stop a vertical swipe on the strip from scrolling the page
    <div data-hours className="no-scrollbar -mx-4 flex snap-x snap-proximity gap-1.5 overflow-x-auto px-3">
      {items.map(it =>
        it.kind === 'step' ? (
          <div data-testid="hour" className={COLUMN} key={it.t}>
            <div data-testid="hour-time" className={TIME}>
              {it.now ? 'Now' : hourLabel(it.t, s.clock)}
            </div>
            <WeatherIcon className={ICON} symbol={it.symbol} size={40} />
            <div className="font-medium text-[16px] tabular-nums">{deg(it.temp, s.unit)}</div>
            {hasPop && (
              <div data-testid="hour-pop" className="mt-px h-[13px] font-semibold text-(--pop) text-[10.5px]">
                {it.pop >= 10 ? `${it.pop}%` : ''}
              </div>
            )}
          </div>
        ) : (
          <div data-testid="sun" className={COLUMN} key={`sun${it.t}`}>
            <div className={TIME}>{timeLabel(it.t, s.clock)}</div>
            <img
              className={`${ICON} on-light:icon-edge`}
              src={`${base}icons/fill-static/${it.rise ? 'sunrise' : 'sunset'}.svg`}
              width={40}
              height={40}
              alt=""
              decoding="async"
              draggable={false}
            />
            <div className="font-medium text-[13px] leading-[19px]">{it.rise ? 'Sunrise' : 'Sunset'}</div>
          </div>
        ),
      )}
    </div>
  );
}
