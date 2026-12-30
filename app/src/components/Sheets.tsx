// Konsta UI (with tailwind-merge) is only imported by lazy chunks, so it stays out of the main bundle
import { KonstaProvider } from 'konsta/react';
import { platform } from '../lib/platform.ts';
import { AirDrawer } from './AirDrawer.tsx';
import { DayDrawer } from './DayDrawer.tsx';
import { SearchSheet } from './SearchSheet.tsx';
import { SettingsSheet } from './SettingsSheet.tsx';

export default function Sheets() {
  return (
    <KonstaProvider theme={platform}>
      <DayDrawer />
      <AirDrawer />
      <SettingsSheet />
      <SearchSheet />
    </KonstaProvider>
  );
}
