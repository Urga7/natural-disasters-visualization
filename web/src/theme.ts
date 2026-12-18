import { hcl, interpolateLab, piecewise } from 'd3';

export const theme = {
  ocean: '#13233a',
  oceanLit: '#1f3a5c',
  oceanShadow: '#0b1626',
  atmosphere: 'rgba(91, 184, 240, 0.28)',
  land: '#2a3d5a',
  graticule: 'rgba(120, 150, 190, 0.18)',
  highlight: '#ffffff',
} as const;

/** For density of several hazards at once, so the colour doesn't suggest one of them. */
const NEUTRAL_RAMP = ['#5f6b7d', '#aeb9c8', '#f5f7fa'];
const RAMP_DARK_LIGHTNESS = 45;
const RAMP_LIGHT_LIGHTNESS = 97;

/**
 * A sequential ramp in the hazard's own hue, its lightness rising evenly from few to many events. Few is dark but
 * still clears 2:1 against both ocean and land; many is the brightest thing on the dark globe.
 */
export function densityRamp(hazardColors: readonly string[]): (t: number) => string {
  if (hazardColors.length !== 1) return piecewise(interpolateLab, NEUTRAL_RAMP);
  const base = hcl(hazardColors[0]);
  return piecewise(interpolateLab, [
    hcl(base.h, base.c * 0.8, RAMP_DARK_LIGHTNESS).formatHex(),
    base.formatHex(),
    hcl(base.h, base.c * 0.2, RAMP_LIGHT_LIGHTNESS).formatHex(),
  ]);
}
