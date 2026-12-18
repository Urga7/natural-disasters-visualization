import { describe, expect, it } from 'vitest';
import { CIRCLE_ANIMATION } from './animation';
import { assembleTracks, countedTimes, rankingValue, tracksOf } from './tracks';
import type { HazardEvent, HazardLayer } from './types';
import { filterByValue, valueExtent } from './valueFilter';

const position = (trackId: string, time: number, value: number) => ({
  trackId,
  event: { time, lat: 0, lon: time, value, pct: 0, description: '' } as HazardEvent,
});

function layerOf(events: HazardEvent[]): HazardLayer {
  const sorted = [...events].sort((a, b) => a.time - b.time);
  return {
    definition: {
      id: 'storms', label: 'Storms', color: '#fff', load: async () => [],
      animation: CIRCLE_ANIMATION, settings: [], formatValue: () => '',
    },
    events: sorted,
    times: Float64Array.from(sorted, (event) => event.time),
    coverage: [0, 100],
    source: '',
  };
}

describe('assembleTracks', () => {
  const tracks = assembleTracks([position('b', 5, 40), position('a', 3, 90), position('a', 1, 30), position('b', 4, 60)]);

  it('groups positions into tracks in time order and links them back', () => {
    const a = tracks.find((track) => track.id === 'a')!;
    expect(a.points.map((point) => point.time)).toEqual([1, 3]);
    expect(a.points.every((point) => point.track === a)).toBe(true);
  });

  it('finds the strongest position of each track', () => {
    expect(tracks.map((track) => [track.id, track.peak.value])).toEqual([['b', 60], ['a', 90]]);
  });
});

describe('a layer of tracks', () => {
  const tracks = assembleTracks([position('a', 1, 30), position('a', 3, 90), position('b', 4, 60), position('b', 5, 40)]);
  const layer = layerOf(tracks.flatMap((track) => [...track.points]));

  it('lists its tracks in order of their first position', () => {
    expect(tracksOf(layer).map((track) => track.id)).toEqual(['a', 'b']);
  });

  it('counts each track once, when it began', () => {
    expect(Array.from(countedTimes(layer))).toEqual([1, 4]);
  });

  it('ranks and filters whole tracks by their peak', () => {
    expect(rankingValue(layer.events[0])).toBe(90);
    expect(valueExtent(layer)).toEqual([60, 90]);
    expect(tracksOf(filterByValue(layer, [70, 100])).map((track) => track.id)).toEqual(['a']);
    expect(filterByValue(layer, [70, 100]).events).toHaveLength(2);
  });
});
