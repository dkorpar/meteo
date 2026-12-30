import type { Warning } from '../../../shared/types.ts';
import { cx } from '../lib/cx.ts';
import { windowLabel } from '../lib/format.ts';
import { ALERT_STYLE } from '../lib/theme.ts';
import type { Settings } from '../state/settings.ts';
import { CARD, PAD } from './card.ts';

const base = import.meta.env.BASE_URL;

const ALERT_COLOURS = {
  yellow: 'bg-[#ffd84a] text-[#2b2200]',
  orange: 'bg-[#ff9a2e] text-[#2b1600]',
  red: 'bg-danger text-white',
} as const;

interface Props {
  warning: Warning;
  now: number;
  s: Settings;
  county?: string;
  /** Count of the other warnings ("+2 more") */
  more?: number;
  /** A button when set (main screen); plain in the day drawer */
  onClick?: () => void;
}

/** CAP warning card: level colour and icon, title, county and time window */
export function AlertCard({ warning, now, s, county, more = 0, onClick }: Props) {
  const style = ALERT_STYLE[warning.level];
  const body = (
    <>
      <span className="grid size-[38px] flex-none place-items-center rounded-full bg-white/85">
        <img src={`${base}icons/fill-static/code-${style}.svg`} width={32} height={32} alt="" />
      </span>
      <span>
        <b className="block font-semibold text-[15px]">{warning.title}</b>
        <small className="text-[13px] opacity-80">
          {county ? `${county} · ` : ''}
          {windowLabel(warning.onset, warning.expires, now, s.clock)}
          {more > 0 ? ` · +${more} more` : ''}
        </small>
      </span>
    </>
  );
  const className = cx(CARD, PAD, 'flex w-full items-center gap-3 text-left', ALERT_COLOURS[style]);
  return onClick ? (
    <button type="button" data-testid="alert" data-style={style} className={className} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div data-testid="alert" data-style={style} className={className}>
      {body}
    </div>
  );
}
