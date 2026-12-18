import { loadCsv } from '../data/loadCsv';
import { byValue } from './animation';
import { parsePointEvent } from './parsePointEvent';
import { pointLayerSettings } from './settings';
import type { LayerDefinition } from './types';

export const earthquakes: LayerDefinition = {
  id: 'earthquakes',
  label: 'Earthquakes',
  color: '#f5c451',
  load: () => loadCsv('earthquakes.csv', (row) => parsePointEvent(row, { time: 'time', value: 'mag', description: 'place' })),
  animation: {
    glyph: 'crack',
    // Magnitude is already logarithmic in energy; percentiles would squeeze M6.5 and M9 into nearly the same crack.
    intensity: byValue(4.5, 9),
    size: { min: 24, max: 264, exponent: 1.5 },
    appearSeconds: 0.7,
    visibleSeconds: 1.5,
    fadeSeconds: 1,
    // Kept low because the cracks are large: a stronger trace builds solid bands along the plate boundaries.
    traceOpacity: 0.03,
  },
  settings: pointLayerSettings('Magnitude', 'Crack'),
  formatValue: (event) => `M ${event.value.toFixed(1)}`,
};
