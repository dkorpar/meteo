import { useState } from 'react';
import { useStore } from '../state/store.ts';
import { isOpen, ui } from '../state/ui.ts';
import { usePlatform } from './usePlatform.ts';

export function useApp() {
  const croatiaOpen = useStore(ui, u => isOpen(u, 'croatia'));
  // The Croatia overlay mounts on its first opening and then stays, so it can slide out and in
  const [croatiaMounted, setCroatiaMounted] = useState(croatiaOpen);
  if (croatiaOpen && !croatiaMounted) setCroatiaMounted(true);
  return { platform: usePlatform(), croatiaMounted };
}
