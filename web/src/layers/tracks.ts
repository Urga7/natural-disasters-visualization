import type { HazardEvent, HazardLayer, Track } from './types';

export interface TrackPosition {
  trackId: string;
  event: HazardEvent;
}

const tracksByLayer = new WeakMap<HazardLayer, readonly Track[]>();
const countedTimesByLayer = new WeakMap<HazardLayer, Float64Array>();

/** Groups positions into tracks, links every position to its track and finds each track's strongest position. */
export function assembleTracks(positions: readonly TrackPosition[]): Track[] {
  const pointsById = new Map<string, HazardEvent[]>();
  for (const { trackId, event } of positions) {
    const points = pointsById.get(trackId) ?? [];
    points.push(event);
    pointsById.set(trackId, points);
  }
  return [...pointsById].map(([id, points]) => {
    points.sort((a, b) => a.time - b.time);
    const peak = points.reduce((best, point) => (point.value > best.value ? point : best));
    const track: Track = { id, points, peak };
    for (const point of points) point.track = track;
    return track;
  });
}

/** The tracks the layer's events belong to, in order of their first position. Empty for layers without tracks. */
export function tracksOf(layer: HazardLayer): readonly Track[] {
  let tracks = tracksByLayer.get(layer);
  if (!tracks) {
    tracks = [...new Set(layer.events.flatMap((event) => (event.track ? [event.track] : [])))];
    tracksByLayer.set(layer, tracks);
  }
  return tracks;
}

/** When each hazard of the layer happened, for counting: a track counts once, when it began. */
export function countedTimes(layer: HazardLayer): Float64Array {
  let times = countedTimesByLayer.get(layer);
  if (!times) {
    const tracks = tracksOf(layer);
    times = tracks.length ? Float64Array.from(tracks, (track) => track.points[0].time) : layer.times;
    countedTimesByLayer.set(layer, times);
  }
  return times;
}

/** A moving hazard is filtered and ranked by its strongest moment, so a filter keeps or drops whole tracks. */
export function rankingValue(event: HazardEvent): number {
  return event.track ? event.track.peak.value : event.value;
}
