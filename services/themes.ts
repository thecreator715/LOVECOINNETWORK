export interface ThemeDef {
  gradient: string;
  color: string;
  glow: string;
  border: string;
  surface: string;
}

const PALETTE: [string, string, string][] = [
  ['Classic Red', '#ff4d4d', '#b30000'],
  ['Neon Pink', '#ff3dd6', '#800080'],
  ['Electric Blue', '#22d3ee', '#1d4ed8'],
  ['Cyber Green', '#34f56a', '#006400'],
  ['Sunset Orange', '#ff8c00', '#ff4500'],
  ['Royal Purple', '#9370db', '#4b0082'],
  ['Gold Leaf', '#ffd700', '#b8860b'],
  ['Emerald Forest', '#50c878', '#004b23'],
  ['Arctic Cyan', '#7ee7e7', '#008b8b'],
  ['Midnight Lavender', '#b9a8ff', '#483d8b'],
  ['Crimson Tide', '#ee2b52', '#800000'],
  ['Deep Sea Blue', '#3b9bff', '#000080'],
  ['Acid Lime', '#ccff00', '#4cbb17'],
  ['Volcanic Ash', '#ff5a1f', '#3a0d00'],
  ['Rose Quartz', '#f7a6a4', '#6f87c4'],
  ['Amethyst Dream', '#a97ae0', '#4b0082'],
  ['Topaz Glow', '#ffc87c', '#ff9a44'],
  ['Sapphire Sky', '#3f7bff', '#0a2a7a'],
  ['Ruby Spark', '#f0286c', '#4a0404'],
  ['Mint Frost', '#98ff98', '#00803a'],
  ['Peach Fuzz', '#ffbe98', '#ff8c00'],
  ['Silver Lining', '#d6d6e0', '#5a5a68'],
];

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(p, q, h + 1 / 3))}${to(f(p, q, h))}${to(f(p, q, h - 1 / 3))}`;
}

/** A companion highlight colour: hue-shifted and lifted so gradients stay luminous. */
export function accentFrom(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  return hslToHex(h + 34, Math.max(0.65, s), Math.min(0.68, Math.max(0.58, l)));
}

function buildTheme(c1: string, c2: string): ThemeDef {
  const [r, g, b] = hexToRgb(c1);
  const mix = (k: number) => `#${[r, g, b].map(v => Math.round(v * k).toString(16).padStart(2, '0')).join('')}`;
  return {
    gradient: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
    color: c1,
    glow: `rgba(${r}, ${g}, ${b}, 0.42)`,
    border: `rgba(${r}, ${g}, ${b}, 0.22)`,
    surface: mix(0.1),
  };
}

export const THEME_TABLE: Record<string, ThemeDef> = Object.fromEntries(
  PALETTE.map(([name, c1, c2]) => [name, buildTheme(c1, c2)])
);

export const THEME_NAMES = PALETTE.map(p => p[0]);
