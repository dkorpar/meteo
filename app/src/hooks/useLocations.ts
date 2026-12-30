// Static location data for hooks; the first user starts loading its chunk.
import { useEffect } from 'react';
import type { CountyMap, StaticLocation } from '../../../shared/types.ts';
import { loadCounties, loadLocations, type StaticData, staticData } from '../state/locations.ts';
import { useStore } from '../state/store.ts';

/** All 323 locations with their indexes; `list` is null until the chunk has loaded. */
export function useLocations(): StaticData {
  const data = useStore(staticData);
  const loaded = data.list !== null;
  useEffect(() => {
    if (!loaded) loadLocations();
  }, [loaded]);
  return data;
}

export function useLocation(code: string): StaticLocation | undefined {
  return useLocations().byCode.get(code);
}

/** County outlines for the warnings map; null until loaded. Loading starts once `wanted` is true. */
export function useCounties(wanted = true): CountyMap | null {
  const map = useStore(staticData, s => s.counties);
  const load = wanted && map === null;
  useEffect(() => {
    if (load) loadCounties();
  }, [load]);
  return map;
}
