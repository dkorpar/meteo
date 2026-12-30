// The 323 DHMZ locations and the county outlines, loaded as separate chunks so the main bundle stays small.
import type { CountyMap, StaticLocation } from '../../../shared/types.ts';
import { createStore } from './store.ts';

export interface StaticData {
  list: StaticLocation[] | null;
  byCode: Map<string, StaticLocation>;
  /** EMMA_ID -> county name */
  countyByArea: Map<string, string>;
  counties: CountyMap | null;
}

export const staticData = createStore<StaticData>({
  list: null,
  byCode: new Map(),
  countyByArea: new Map(),
  counties: null,
});

let locations: Promise<StaticLocation[]> | null = null;

export function loadLocations(): Promise<StaticLocation[]> {
  locations ??= import('../static/locations.json').then(m => {
    const list = m.default as StaticLocation[];
    staticData.set(s => ({
      ...s,
      list,
      byCode: new Map(list.map(l => [l.code, l])),
      countyByArea: new Map(list.map(l => [l.area, l.county])),
    }));
    return list;
  });
  return locations;
}

let counties: Promise<CountyMap> | null = null;

export function loadCounties(): Promise<CountyMap> {
  counties ??= import('../static/counties.json').then(m => {
    const map = m.default as CountyMap;
    staticData.set(s => ({ ...s, counties: map }));
    return map;
  });
  return counties;
}
