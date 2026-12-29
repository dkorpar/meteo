import { Block, BlockFooter, BlockTitle, Segmented, SegmentedButton } from 'konsta/react';
import { type Settings, settings, updateSettings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { Sheet, SheetHeader } from './Sheet.tsx';

const base = import.meta.env.BASE_URL;

function Choice<K extends keyof Settings>({ name, options }: { name: K; options: [Settings[K], string][] }) {
  const s = useStore(settings);
  return (
    <Segmented strong>
      {options.map(([value, label]) => (
        <SegmentedButton
          key={value}
          active={s[name] === value}
          aria-pressed={s[name] === value}
          onClick={() => updateSettings({ [name]: value } as Partial<Settings>)}
        >
          {label}
        </SegmentedButton>
      ))}
    </Segmented>
  );
}

export function SettingsSheet() {
  const u = useStore(ui);
  return (
    <Sheet
      id="settings"
      label="Settings"
      open={isOpen(u, 'settings')}
      onClose={() => closeLayers('settings')}
      className="px-0 pb-[calc(var(--k-safe-area-bottom)+8px)] text-ink"
    >
      <div className="px-4">
        <SheetHeader title="Settings" action="Done" onAction={() => closeLayers('settings')} />
      </div>
      <BlockTitle className="mt-2">Temperature</BlockTitle>
      <Block>
        <Choice
          name="unit"
          options={[
            ['C', '°C'],
            ['F', '°F'],
          ]}
        />
      </Block>
      <BlockTitle>Time format</BlockTitle>
      <Block>
        <Choice
          name="clock"
          options={[
            ['24', '24-hour'],
            ['12', '12-hour'],
          ]}
        />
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
