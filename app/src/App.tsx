import { Suspense } from 'react';
import { LocationsPanel } from './components/LocationsPanel.tsx';
import { lazyChunk } from './components/lazy.ts';
import { MainScreen } from './components/MainScreen.tsx';
import { useApp } from './hooks/useApp.ts';
import { cx } from './lib/cx.ts';

const CroatiaPage = lazyChunk(() => import('./components/CroatiaPage.tsx').then(m => ({ default: m.CroatiaPage })));
// Rendered right away, so the sheets load just after the first paint and are ready before a tap
const Sheets = lazyChunk(() => import('./components/Sheets.tsx').then(m => ({ default: m.Sheets })));

export function App() {
  const { platform, croatiaMounted } = useApp();
  return (
    // k-ios / k-material turn on Konsta's platform styles; safe-areas sets the --k-safe-area-* insets
    <div className={cx('safe-areas fixed inset-0 overflow-hidden', platform === 'ios' ? 'k-ios' : 'k-material')}>
      <MainScreen />
      <LocationsPanel />
      {croatiaMounted ? (
        <Suspense fallback={null}>
          <CroatiaPage />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        <Sheets />
      </Suspense>
    </div>
  );
}
