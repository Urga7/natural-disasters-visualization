import { geoPath } from 'd3';
import type { Track } from '../layers/types';
import { theme } from '../theme';
import type { GlobeFrame } from './globe';

/** The hovered track, drawn over everything so it stands out from the tracks around it. */
export function outlineTrack(context: CanvasRenderingContext2D, frame: GlobeFrame, track: Track): void {
  context.beginPath();
  geoPath(frame.projection, context)({ type: 'LineString', coordinates: track.points.map(({ lon, lat }) => [lon, lat]) });
  context.strokeStyle = theme.highlight;
  context.lineWidth = 2;
  context.lineJoin = 'round';
  context.stroke();
}
