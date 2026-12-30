// Konsta UI (with tailwind-merge) is only imported by lazy chunks, so it stays out of the main bundle
import { KonstaProvider } from 'konsta/react';
import { usePlatform } from '../hooks/usePlatform.ts';
import { AirDrawer } from './AirDrawer.tsx';
import { DayDrawer } from './DayDrawer.tsx';
import { SearchSheet } from './SearchSheet.tsx';
import { SettingsSheet } from './SettingsSheet.tsx';

export function Sheets() {
  const platform = usePlatform();
  return (
    <KonstaProvider theme={platform}>
      <DayDrawer />
      <AirDrawer />
      <SettingsSheet />
      <SearchSheet />
    </KonstaProvider>
  );
}
