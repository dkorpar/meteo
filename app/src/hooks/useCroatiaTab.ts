import { usePlatform } from './usePlatform.ts';
import { useTopBar } from './useTopBar.ts';

/** The Croatia page as the first page of the main screen */
export function useCroatiaTab() {
  return { platform: usePlatform(), ...useTopBar() };
}
