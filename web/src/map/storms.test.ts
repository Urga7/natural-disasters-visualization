import { describe, expect, it } from 'vitest';
import { byValue, CIRCLE_ANIMATION } from '../layers/animation';
import { assembleTracks } from '../layers/tracks';
import type { HazardEvent, HazardLayer } from '../layers/types';
import { FLOATS_PER_EVENT } from './eventRenderer';
import { positionsAt } from './storms';

const HOUR = 3_600_000;
const animation = { ...CIRCLE_ANIMATION, intensity: byValue(0, 100) };
const point = (time: number, lon: number, value: number) =>
  ({ trackId: 'storm', event: { time, lat: 0, lon, value, pct: 0, description: '' } as HazardEvent });

const [track] = assembleTracks([point(0, 0, 20), point(6 * HOUR, 10, 60), point(12 * HOUR, 20, 100)]);
const layer = {
  definition: { id: 'storms', label: 'Storms', color: '#fff', load: async () => [], animation, settings: [], formatValue: () => '' },
  events: track.points,
  times: Float64Array.from(track.points, (event) => event.time),
  coverage: [0, 12 * HOUR],
  source: '',
} satisfies HazardLayer;

describe('positionsAt', () => {
  it('places a storm between its recorded positions and interpolates its strength', () => {
    const data = positionsAt(layer, animation, 9 * HOUR, 0);
    expect(data).toHaveLength(FLOATS_PER_EVENT);
    const lon = (Math.atan2(data[1], data[0]) * 180) / Math.PI;
    expect(lon).toBeCloseTo(15, 0);
    expect(data[4]).toBeCloseTo(0.8);
  });

  it('shows no storm before it formed or after it ended', () => {
    expect(positionsAt(layer, animation, -HOUR, 0)).toHaveLength(0);
    expect(positionsAt(layer, animation, 13 * HOUR, 0)).toHaveLength(0);
  });
});
