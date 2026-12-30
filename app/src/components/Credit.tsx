import { cx } from '../lib/cx.ts';

interface Props {
  /** Replaces the default colour */
  className?: string;
}

/** "Source: DHMZ / meteo.hr" (licence condition); the link looks like plain text */
export function Credit({ className }: Props) {
  return (
    <div className={cx('pt-4 text-center text-[10.5px]', className ?? 'text-(--muted)')}>
      Source: DHMZ /{' '}
      <a href="https://meteo.hr" target="_blank" rel="noopener noreferrer">
        meteo.hr
      </a>
    </div>
  );
}
