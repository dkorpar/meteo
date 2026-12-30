// UI glyphs from the mockup. Pin, drop and umbrella are filled; wind is outlined.

interface Props {
  size?: number;
  className?: string;
}

export const Pin = ({ size = 15 }: Props) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      d="M12 1.8a7.6 7.6 0 0 0-7.6 7.6c0 5.6 6.4 12 6.7 12.3a1.3 1.3 0 0 0 1.8 0c.3-.3 6.7-6.7 6.7-12.3A7.6 7.6 0 0 0 12 1.8zm0 10.4a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6z"
    />
  </svg>
);

export const Arrow = ({ size = 15, className }: Props) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M20.3 3.7a1 1 0 0 0-1.1-.2l-16 7a1 1 0 0 0 .2 1.9l6.9 1.3 1.3 6.9a1 1 0 0 0 1.9.2l7-16a1 1 0 0 0-.2-1.1z" />
  </svg>
);

/** Folded map: the Croatia page */
export const MapGlyph = ({ size = 15, className }: Props) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20" />
  </svg>
);
export const Chevron = () => (
  <svg
    className="opacity-55"
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const Forward = () => (
  <svg
    className="flex-none opacity-45"
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m9 5 7 7-7 7" />
  </svg>
);

export const Back = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m15 5-7 7 7 7" />
  </svg>
);

export const Gear = () => (
  <svg
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </svg>
);

export const Wind = () => (
  <svg
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7" />
  </svg>
);

export const Drop = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2.3c-.4 0-.7.2-1 .5C9.6 4.5 5.3 9.8 5.3 14.2a6.7 6.7 0 0 0 13.4 0c0-4.4-4.3-9.7-5.7-11.4-.3-.3-.6-.5-1-.5z" />
  </svg>
);

export const Umbrella = ({ size = 19 }: Props) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2a1 1 0 0 1 1 1v.6A9.5 9.5 0 0 1 21.5 13a1 1 0 0 1-1 1H13v4.5a3 3 0 0 1-6 0 1 1 0 1 1 2 0 1 1 0 0 0 2 0V14H3.5a1 1 0 0 1-1-1A9.5 9.5 0 0 1 11 3.6V3a1 1 0 0 1 1-1z" />
  </svg>
);

export const Plus = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const SearchGlyph = () => (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#7C7B80"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const Spinner = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M12 3a9 9 0 1 1-8.5 6" />
  </svg>
);

/** Rain probability with a small filled umbrella; empty below 10 % (keeps the grid column). */
export const RainChance = ({ pop }: { pop: number }) => (
  <span
    data-testid="rain"
    className="flex items-center justify-end gap-1 font-semibold text-(--pop) text-[13px] tabular-nums"
  >
    {pop >= 10 ? (
      <>
        <Umbrella size={13} />
        {pop}%
      </>
    ) : null}
  </span>
);
