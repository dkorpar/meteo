import { KonstaProvider } from 'konsta/react';
import { useCroatiaTab } from '../hooks/useCroatiaTab.ts';
import { CroatiaPanels } from './CroatiaPanels.tsx';
import { TopBar } from './TopBar.tsx';

/** The Croatia page as the first page of the main screen */
export function CroatiaTab() {
  const { platform, onOpenLocations, onOpenSettings } = useCroatiaTab();
  return (
    <KonstaProvider theme={platform}>
      <TopBar icon="map" name="Croatia" onOpenLocations={onOpenLocations} onOpenSettings={onOpenSettings} />
      <div className="mt-3">
        <CroatiaPanels />
      </div>
    </KonstaProvider>
  );
}
