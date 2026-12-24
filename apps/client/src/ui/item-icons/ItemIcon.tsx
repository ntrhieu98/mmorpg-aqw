import { ECONOMY_ITEMS, type EconomyItemDef } from '@aethelore/shared';
import { useId } from 'react';
import { ICONS, PALETTES } from './catalog.js';
import { INK } from './paint.js';
import { SHAPES } from './shapes.js';

const FRAMES: Record<EconomyItemDef['rarity'], [border: string, back: string]> = {
  common: ['#8b95a7', '#2b3342'],
  uncommon: ['#4ade80', '#173d2a'],
  rare: ['#4aa8ff', '#16305a'],
  epic: ['#c77dff', '#3a1b5e'],
  legendary: ['#ffb020', '#5a3208'],
};

/** Mixes a hex colour towards white (amount > 0) or black (amount < 0). */
function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0;
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(c + (target - c) * Math.abs(amount));
  });
  return `rgb(${channels.join(',')})`;
}

/** The item's name is always written next to the icon, so screen readers skip the picture. */
export function ItemIcon({ itemId, size = 44 }: { itemId: string; size?: number }) {
  const uid = useId();
  const def = ECONOMY_ITEMS[itemId];
  const icon = ICONS[itemId];
  if (!def || !icon) return null;

  const [shape, paletteId] = icon;
  const [main, trim, glow] = PALETTES[paletteId];
  const [border, back] = FRAMES[def.rarity];
  const ref = (name: string) => `${uid}${name}`;
  const fill = (name: string) => `url(#${ref(name)})`;

  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={ref('m')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={shade(main, 0.35)} />
          <stop offset="0.5" stopColor={main} />
          <stop offset="1" stopColor={shade(main, -0.42)} />
        </linearGradient>
        <linearGradient id={ref('t')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(trim, 0.4)} />
          <stop offset="1" stopColor={shade(trim, -0.3)} />
        </linearGradient>
        <radialGradient id={ref('b')} cx="0.5" cy="0.42" r="0.7">
          <stop offset="0" stopColor={shade(back, 0.3)} />
          <stop offset="1" stopColor={shade(back, -0.5)} />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="10" fill={fill('b')} stroke={INK} strokeWidth="4" />
      {def.rarity === 'legendary' && (
        <g stroke={border} strokeWidth="3" opacity="0.32">
          {[0, 30, 60, 90, 120, 150].map((a) => (
            <path key={a} d="M8,32 H56" transform={`rotate(${a} 32 32)`} />
          ))}
        </g>
      )}
      <svg x="8" y="8" width="48" height="48" viewBox="0 0 48 48" overflow="visible">
        {SHAPES[shape]({
          main: fill('m'),
          trim: fill('t'),
          light: shade(main, 0.6),
          dark: shade(main, -0.5),
          trimDark: shade(trim, -0.35),
          glow,
        })}
      </svg>
      <rect x="3" y="3" width="58" height="58" rx="9" fill="none" stroke={border} strokeWidth="2.6" />
      {def.gemPrice > 0 && (
        <g>
          <path d="M53,43 L61.5,51.5 L53,62 L44.5,51.5 Z" fill="#e879f9" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M53,45.4 L53,59 L46.8,51.5 Z" fill="#fff" opacity="0.45" />
        </g>
      )}
    </svg>
  );
}
