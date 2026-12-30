import type { ClockFormat, Unit } from '../lib/format.ts';
import { settings, updateSettings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { useSheetDrag } from './useSheetDrag.ts';

export function useSettingsSheet() {
  const open = useStore(ui, u => isOpen(u, 'settings'));
  const { unit, clock } = useStore(settings);
  const onClose = () => closeLayers('settings');
  return {
    open,
    onClose,
    sheetRef: useSheetDrag(onClose),
    unit,
    clock,
    onUnit: (value: Unit) => updateSettings({ unit: value }),
    onClock: (value: ClockFormat) => updateSettings({ clock: value }),
  };
}
