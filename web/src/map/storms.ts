import { bisector } from 'd3';
import type { AnimationConfig } from '../layers/animation';
import { tracksOf } from '../layers/tracks';
import type { HazardEvent, HazardLayer } from '../layers/types';
import { DAY_MS } from '../time/timeRange';
import { eventSeed, FLOATS_PER_EVENT } from './eventRenderer';
import { toCartesian } from './globe';

const byTime = bisector((point: HazardEvent) => point.time).right;

/**
 * Where each moving hazard under way at `time` is, as glyph data for the event renderer: positions and strength are
 * interpolated between the two recorded positions around that time.
 */
export function positionsAt(layer: HazardLayer, animation: AnimationConfig, time: number, epoch: number): Float32Array {
  const active = tracksOf(layer).filter(({ points }) => points[0].time <= time && time <= points[points.length - 1].time);
  const data = new Float32Array(active.length * FLOATS_PER_EVENT);
  active.forEach(({ points }, i) => {
    const next = Math.min(Math.max(byTime(points, time), 1), points.length - 1);
    const from = points[next - 1];
    const to = points[next];
    const share = to.time > from.time ? (time - from.time) / (to.time - from.time) : 0;
    const a = toCartesian(from.lon, from.lat);
    const b = toCartesian(to.lon, to.lat);
    const mixed = a.map((value, axis) => value + (b[axis] - value) * share);
    const length = Math.hypot(...mixed);
    const offset = i * FLOATS_PER_EVENT;
    data.set(mixed.map((value) => value / length), offset);
    data[offset + 3] = (time - epoch) / DAY_MS;
    data[offset + 4] = animation.intensity(from) + (animation.intensity(to) - animation.intensity(from)) * share;
    data[offset + 5] = eventSeed(points[0]);
  });
  return data;
}
