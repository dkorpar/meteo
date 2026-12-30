import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { usePlatform } from './usePlatform.ts';

/** The Croatia overlay, opened from Locations or a warning card */
export function useCroatiaPage() {
  const open = useStore(ui, u => isOpen(u, 'croatia'));
  const fromLocations = useStore(ui, u => isOpen(u, 'locations'));
  return {
    platform: usePlatform(),
    open,
    backLabel: fromLocations ? 'Locations' : 'Back',
    onBack: () => closeLayers('croatia'),
  };
}
