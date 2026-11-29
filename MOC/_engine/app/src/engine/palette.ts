import { hexToLinear } from './util';
import project from '@project/project.json';

// The whole video lives in a restrained palette: ink, bone, and one signal colour.
// The kit's defaults are below; a project can override any key with "theme" in project.json, e.g.
//   "theme": { "signal": "#2EC4FF", "ember": "#8BE3FF", "blood": "#0E6FA8" }
// (signal = the accent, ember = its hot/light version, blood = its deep/dark version).
const DEFAULT_HEX = {
  ink: '#0A0A0B', // background black (slightly warm)
  ink2: '#151517', // raised black (panels)
  graphite: '#5E5B57', // dim lines, secondary text
  ash: '#9C978F', // mid grey
  bone: '#EEE9DF', // paper white, primary text
  signal: '#FF4D12', // the accent colour
  ember: '#FF8A3D', // hotter, lighter accent for cores/highlights
  blood: '#C21D0B', // deep accent for shadows / accent on paper
  acid: '#D8FF3C', // a rare second accent
};
const THEME = ((project as any).theme ?? {}) as Partial<Record<keyof typeof DEFAULT_HEX, string>>;
export const HEX = { ...DEFAULT_HEX, ...THEME } as typeof DEFAULT_HEX;

export type PaletteKey = keyof typeof HEX;

/** Linear RGB triplets for GL uniforms. */
export const LIN: Record<PaletteKey, [number, number, number]> = Object.fromEntries(
  Object.entries(HEX).map(([k, v]) => [k, hexToLinear(v)]),
) as Record<PaletteKey, [number, number, number]>;

/** CSS rgba() for Canvas2D. Accepts a palette key or a '#RRGGBB' hex. */
export function rgba(key: PaletteKey | string, a = 1): string {
  const hex = (HEX as Record<string, string>)[key] ?? key;
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
