import { glyphSize, type AnimationConfig } from '../layers/animation';
import type { HazardEvent, HazardLayer, Track } from '../layers/types';
import { FLOATS_PER_EVENT } from './eventRenderer';
import { projectPoint, type GlobeFrame } from './globe';
import { FLOATS_PER_SEGMENT, type Segments } from './trackRenderer';

const MIN_PICK_RADIUS = 8;
const GLYPH_PICK_SHARE = 0.35;

export interface PickTarget {
  layer: HazardLayer;
  /** The layer's animation as configured, so hits match the glyph sizes on screen. */
  animation: AnimationConfig;
  packed: Float32Array;
  range: [from: number, to: number];
}

export interface Hit {
  layer: HazardLayer;
  event: HazardEvent;
  x: number;
  y: number;
  radius: number;
}

export function pickEvent(targets: readonly PickTarget[], frame: GlobeFrame, pointerX: number, pointerY: number): Hit | null {
  let best: Hit | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const { layer, animation, packed, range } of targets) {
    for (let i = range[0]; i < range[1]; i++) {
      const offset = i * FLOATS_PER_EVENT;
      const point = projectPoint(frame, packed[offset], packed[offset + 1], packed[offset + 2]);
      if (!point.visible) continue;
      const distance = Math.hypot(point.x - pointerX, point.y - pointerY);
      const radius = Math.max(MIN_PICK_RADIUS, glyphSize(animation, packed[offset + 4]) * GLYPH_PICK_SHARE);
      if (distance <= radius && distance < bestDistance) {
        bestDistance = distance;
        best = { layer, event: layer.events[i], x: point.x, y: point.y, radius };
      }
    }
  }
  return best;
}

/** Pointer distance, in pixels beyond a line's edge, that still counts as touching it. */
const TRACK_PICK_SLACK = 4;

export interface TrackPickTarget {
  layer: HazardLayer;
  segments: Segments;
  range: [from: number, to: number];
  /** Line width in pixels at intensity 0 and 1, as drawn. */
  width: { min: number; max: number };
}

export interface TrackHit {
  layer: HazardLayer;
  track: Track;
}

export function pickTrack(targets: readonly TrackPickTarget[], frame: GlobeFrame, pointerX: number, pointerY: number): TrackHit | null {
  let best: TrackHit | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const { layer, segments, range, width } of targets) {
    const { data } = segments;
    for (let i = range[0]; i < range[1]; i++) {
      const offset = i * FLOATS_PER_SEGMENT;
      const from = projectPoint(frame, data[offset], data[offset + 1], data[offset + 2]);
      const to = projectPoint(frame, data[offset + 3], data[offset + 4], data[offset + 5]);
      if (!from.visible || !to.visible) continue;
      const distance = distanceToSegment(pointerX, pointerY, from, to);
      const intensity = (data[offset + 8] + data[offset + 9]) / 2;
      const reach = (width.min + (width.max - width.min) * intensity) / 2 + TRACK_PICK_SLACK;
      if (distance <= reach && distance < bestDistance) {
        bestDistance = distance;
        best = { layer, track: segments.tracks[i] };
      }
    }
  }
  return best;
}

function distanceToSegment(x: number, y: number, from: { x: number; y: number }, to: { x: number; y: number }): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared > 0 ? Math.min(Math.max(((x - from.x) * dx + (y - from.y) * dy) / lengthSquared, 0), 1) : 0;
  return Math.hypot(x - (from.x + t * dx), y - (from.y + t * dy));
}
