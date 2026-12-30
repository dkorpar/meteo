import { Block, BlockFooter, BlockTitle, Segmented, SegmentedButton } from 'konsta/react';
import { useSettingsSheet } from '../hooks/useSettingsSheet.ts';
import type { ClockFormat, Unit } from '../lib/format.ts';
import { Sheet } from './Sheet.tsx';
import { SheetHeader } from './SheetHeader.tsx';

const base = import.meta.env.BASE_URL;
const UNITS: [Unit, string][] = [
  ['C', '°C'],
  ['F', '°F'],
];
const CLOCKS: [ClockFormat, string][] = [
  ['24', '24-hour'],
  ['12', '12-hour'],
];

interface ChoiceProps<T extends string> {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}

function Choice<T extends string>({ value, options, onChange }: ChoiceProps<T>) {
  return (
    <Segmented strong>
      {options.map(([v, label]) => (
        <SegmentedButton key={v} active={value === v} aria-pressed={value === v} onClick={() => onChange(v)}>
          {label}
        </SegmentedButton>
      ))}
    </Segmented>
  );
}

/** °C/°F, 24/12-hour and the credits */
export function SettingsSheet() {
  const { open, onClose, sheetRef, unit, clock, onUnit, onClock } = useSettingsSheet();
  return (
    <Sheet
      ref={sheetRef}
      id="settings"
      label="Settings"
      open={open}
      onClose={onClose}
      className="px-0 pb-[calc(var(--k-safe-area-bottom)+8px)] text-ink"
    >
      <div className="px-4">
        <SheetHeader title="Settings" action="Done" onAction={onClose} />
      </div>
      <BlockTitle className="mt-2">Temperature</BlockTitle>
      <Block>
        <Choice value={unit} options={UNITS} onChange={onUnit} />
      </Block>
      <BlockTitle>Time format</BlockTitle>
      <Block>
        <Choice value={clock} options={CLOCKS} onChange={onClock} />
      </Block>
      <BlockFooter>
        <p>
          Source: DHMZ / meteo.hr · Icons: Meteocons · Coordinates © OpenStreetMap contributors ·{' '}
          <a href={`${base}licenses.txt`} target="_blank" rel="noopener noreferrer">
            Licences
          </a>
        </p>
      </BlockFooter>
    </Sheet>
  );
}
