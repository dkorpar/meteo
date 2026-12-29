import { type Settings, settings, updateSettings } from '../state/settings.ts';
import { useStore } from '../state/store.ts';
import { closeLayers, isOpen, ui } from '../state/ui.ts';
import { Sheet } from './Sheet.tsx';

const base = import.meta.env.BASE_URL;

function Segmented<K extends keyof Settings>({ name, options }: { name: K; options: [Settings[K], string][] }) {
  const s = useStore(settings);
  return (
    <div className="seg">
      {options.map(([value, label]) => (
        <button
          type="button"
          key={value}
          aria-pressed={s[name] === value}
          className={s[name] === value ? 'on' : ''}
          onClick={() => updateSettings({ [name]: value } as Partial<Settings>)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function SettingsSheet() {
  const u = useStore(ui);
  return (
    <Sheet id="settings" label="Settings" open={isOpen(u, 'settings')} onClose={() => closeLayers('settings')}>
      <div className="panel-head">
        <h2>Settings</h2>
        <button type="button" className="textbtn" onClick={() => closeLayers('settings')}>
          Done
        </button>
      </div>
      <div className="setting">
        <span className="label">Temperature</span>
        <Segmented
          name="unit"
          options={[
            ['C', '°C'],
            ['F', '°F'],
          ]}
        />
      </div>
      <div className="setting">
        <span className="label">Time format</span>
        <Segmented
          name="clock"
          options={[
            ['24', '24-hour'],
            ['12', '12-hour'],
          ]}
        />
      </div>
      <div className="note">
        Source: DHMZ / meteo.hr · Icons: Meteocons · Coordinates © OpenStreetMap contributors ·{' '}
        <a className="plain" href={`${base}licenses.txt`} target="_blank" rel="noopener noreferrer">
          Licences
        </a>
      </div>
    </Sheet>
  );
}
