import type { CountyMap as CountyData } from '../../../shared/types.ts';
import { LEVEL } from '../lib/theme.ts';

interface Props {
  /** Outlines; an empty placeholder of the same size while null */
  map: CountyData | null;
  /** EMMA_ID -> highest level (1 = none) */
  levels: Record<string, number>;
  selected?: string | null;
  onSelect?: (emma: string) => void;
  className?: string;
}

/** County outlines from DHMZ's CroatiaRegionsCounties.shp, coloured by warning level. */
export function CountyMap({ map, levels, selected = null, onSelect, className }: Props) {
  if (!map) return <svg className={className} viewBox="0 0 1000 994" aria-hidden="true" />;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${map.width} ${map.height}`}
      role="img"
      aria-label="Warnings map of Croatia"
    >
      {map.counties.map(c => {
        const level = (levels[c.emma] ?? 1) as keyof typeof LEVEL;
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: counties are also listed as buttons below the map
          <path
            key={c.emma}
            d={c.d}
            fill={LEVEL[level].colour}
            data-on={c.emma === selected || undefined}
            onClick={onSelect ? () => onSelect(c.emma) : undefined}
          >
            <title>{`${c.name}: ${LEVEL[level].name}`}</title>
          </path>
        );
      })}
    </svg>
  );
}
