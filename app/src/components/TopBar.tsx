import { Arrow, Chevron, Gear, MapGlyph, Pin } from './glyphs.tsx';

const ICONS = {
  pin: <Pin />,
  here: <Arrow size={14} />,
  map: <MapGlyph size={14} />,
};

interface Props {
  icon: keyof typeof ICONS;
  name: string;
  onOpenLocations: () => void;
  onOpenSettings: () => void;
}

/** Page name (opens Locations) and the settings button */
export function TopBar({ icon, name, onOpenLocations, onOpenSettings }: Props) {
  return (
    <div className="mt-1.5 flex items-center justify-between">
      <button
        type="button"
        className="flex items-center gap-1.5 px-0.5 py-1.5 font-semibold text-[15px]"
        onClick={onOpenLocations}
        aria-label={`${name}, open Locations`}
      >
        {ICONS[icon]} {name} <Chevron />
      </button>
      <button
        type="button"
        className="grid size-[38px] place-items-center rounded-full bg-(--card)"
        onClick={onOpenSettings}
        aria-label="Settings"
      >
        <Gear />
      </button>
    </div>
  );
}
