import { openLayer } from '../state/ui.ts';

const ACTIONS = {
  onOpenLocations: () => openLayer('locations'),
  onOpenSettings: () => openLayer('settings'),
};

/** Buttons of the top bar (location name, settings) */
export const useTopBar = () => ACTIONS;
