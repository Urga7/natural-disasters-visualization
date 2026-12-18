import { glyphSize, type AnimationConfig } from '../layers/animation';
import type { HazardEvent, HazardLayer } from '../layers/types';
import { FLOATS_PER_EVENT } from './eventRenderer';
import { projectPoint, type GlobeFrame } from './globe';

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
