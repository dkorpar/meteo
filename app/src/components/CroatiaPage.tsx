// Loaded on demand (Requirement 12.5).
import { KonstaProvider } from 'konsta/react';
import { useCroatiaPage } from '../hooks/useCroatiaPage.ts';
import { cx } from '../lib/cx.ts';
import { CroatiaPanels } from './CroatiaPanels.tsx';
import { Back } from './glyphs.tsx';

/** The Croatia overlay (from Locations or a warning card); slides in from the right */
export function CroatiaPage() {
  const { platform, open, backLabel, onBack } = useCroatiaPage();
  return (
    <KonstaProvider theme={platform}>
      <section
        className={cx(
          'absolute inset-0 z-6 flex flex-col bg-paper pt-(--k-safe-area-top) text-ink transition-transform duration-350 ease-sheet',
          !open && 'translate-x-full',
        )}
        aria-label="Croatia"
      >
        <div className="px-4">
          <button
            type="button"
            className="flex items-center gap-1 pt-3.5 pb-1 font-medium text-[16px]"
            onClick={onBack}
          >
            <Back />
            {backLabel}
          </button>
          <h2 className="mx-1 mt-0.5 mb-2.5 font-bold text-[30px]">Croatia</h2>
        </div>
        <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(var(--k-safe-area-bottom)+30px)]">
          <CroatiaPanels />
        </div>
      </section>
    </KonstaProvider>
  );
}
