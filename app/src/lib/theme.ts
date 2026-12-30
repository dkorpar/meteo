// Background colours per weather group and the derived palette (ported from the approved "Poster" mockup).
import { type Group, groupOf, isNight } from '../../../shared/symbols.ts';
import type { WarningLevel } from '../../../shared/types.ts';

const BACKGROUNDS: Record<Group, [day: string, night: string]> = {
  clear: ['#C2E2F8', '#1F2B52'],
  partly: ['#BAC5CF', '#2B3242'],
  cloudy: ['#C9CDD2', '#2E3138'],
  rain: ['#5C7FC4', '#1E2B4C'],
  storm: ['#5A4C8A', '#2B244E'],
  snow: ['#DCE6F1', '#334058'],
  sleet: ['#C3CFDC', '#2C3646'],
  fog: ['#D7D0C6', '#3A3733'],
};

export interface Theme {
  bg: string;
  fg: string;
  muted: string;
  glow: string;
  line: string;
  card: string;
  pop: string;
  light: boolean;
}

const hex2rgb = (h: string) => [1, 3, 5].map(i => Number.parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c: number[]) =>
  `#${c
    .map(v =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const mix = (a: string, b: string, p: number) => {
  const x = hex2rgb(a);
  const y = hex2rgb(b);
  return rgb2hex(x.map((v, i) => (v * p) / 100 + (y[i] ?? 0) * (1 - p / 100)));
};
const luminance = (h: string) => {
  const [r = 0, g = 0, b = 0] = hex2rgb(h).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const cache = new Map<string, Theme>();

export function themeFor(group: Group, night: boolean): Theme {
  const key = `${group}${night ? 'n' : 'd'}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const theme = paletteFor(BACKGROUNDS[group][night ? 1 : 0]);
  cache.set(key, theme);
  return theme;
}
/** Theme of a DHMZ symbol; clear day without one */
export const themeForSymbol = (symbol: string | undefined): Theme =>
  symbol ? themeFor(groupOf(symbol), isNight(symbol)) : themeFor('clear', false);

/** The Croatia page keeps the paper look of its white panels */
export const PAPER_THEME: Theme = paletteFor('#EEF0F3');
function paletteFor(bg: string): Theme {
  const light = luminance(bg) > 0.3;
  const fg = light ? '#1B1A1F' : '#FFFFFF';
  return {
    bg,
    fg,
    light,
    muted: mix(fg, bg, 62),
    glow: light ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.07)',
    line: light ? 'rgba(27,26,31,.10)' : 'rgba(255,255,255,.12)',
    // Light backgrounds get a darker tint so white clouds in small icons stay visible
    card: light ? 'rgba(20,32,52,.09)' : 'rgba(255,255,255,.075)',
    pop: light ? '#1D5FBF' : '#9CCBFF',
  };
}

/** CSS custom properties for a theme, e.g. { '--bg': '#C2E2F8' } */
export function themeVars(t: Theme): Record<string, string> {
  return {
    '--bg': t.bg,
    '--fg': t.fg,
    '--muted': t.muted,
    '--glow': t.glow,
    '--line': t.line,
    '--card': t.card,
    '--pop': t.pop,
  };
}

export const LABEL: Record<Group, string> = {
  clear: 'Clear',
  partly: 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  rain: 'Rain',
  sleet: 'Sleet',
  snow: 'Snow',
  storm: 'Thunderstorm',
};

/** Map colour and name per CAP level; 1 = no warning */
export const LEVEL: Record<1 | WarningLevel, { colour: string; name: string }> = {
  1: { colour: '#7CC47F', name: 'No warnings' },
  2: { colour: '#F7D23E', name: 'Yellow' },
  3: { colour: '#FF9A2E', name: 'Orange' },
  4: { colour: '#E5483D', name: 'Red' },
};

export const ALERT_STYLE: Record<WarningLevel, 'yellow' | 'orange' | 'red'> = { 2: 'yellow', 3: 'orange', 4: 'red' };
