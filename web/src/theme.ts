import { interpolateLab, piecewise } from 'd3';

export const theme = {
  ocean: '#13233a',
  oceanLit: '#1f3a5c',
  oceanShadow: '#0b1626',
  atmosphere: 'rgba(91, 184, 240, 0.28)',
  land: '#2a3d5a',
  graticule: 'rgba(120, 150, 190, 0.18)',
  highlight: '#ffffff',
  /**
   * One amber hue whose lightness rises evenly from few to many events. Few is dark but still clears 2:1 against both
   * ocean and land; many is the brightest thing on the dark globe.
   */
  densityRamp: piecewise(interpolateLab, ['#8f6018', '#f0b33f', '#fff6dc']),
} as const;
