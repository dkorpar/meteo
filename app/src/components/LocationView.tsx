import { useLocationView } from '../hooks/useLocationView.ts';
import { Forecast } from './Forecast.tsx';
import { TopBar } from './TopBar.tsx';

const EMPTY = 'grid min-h-[60vh] place-content-center justify-items-center gap-3 text-[16px]';

interface Props {
  page: string;
  code: string;
}

/** One location page of the main screen */
export function LocationView({ page, code }: Props) {
  const m = useLocationView(page, code);
  return (
    <>
      <TopBar {...m.topBar} />
      {m.status === 'ready' ? (
        m.forecast ? (
          <Forecast {...m.forecast} />
        ) : null
      ) : m.status === 'failed' ? (
        <div className={EMPTY}>
          <p>Weather data is unavailable.</p>
          <button type="button" className="rounded-full bg-(--card) px-[18px] py-2 font-semibold" onClick={m.onRetry}>
            Retry
          </button>
        </div>
      ) : (
        <div className={EMPTY} aria-busy="true" />
      )}
    </>
  );
}
