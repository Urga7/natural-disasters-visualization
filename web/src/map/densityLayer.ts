import { geoDistance, geoPath } from 'd3';
import type { DensityCell } from '../density/densityGrid';
import { EARTH_RADIUS_KM } from '../density/densityGrid';
import type { DensityModel } from '../density/densityModel';
import { theme } from '../theme';
import { visibleCap, type GlobeFrame } from './globe';

const CELL_OPACITY = 0.9;
/** A cell's corners lie at most this many cell sizes from its centre, even in the stretched polar cells. */
const CELL_REACH = 4;

export function drawDensity(context: CanvasRenderingContext2D, frame: GlobeFrame, model: DensityModel): void {
  const path = geoPath(frame.projection, context);
  const cap = visibleCap(frame);
  const reach = (CELL_REACH * model.grid.cellKm) / EARTH_RADIUS_KM;

  context.globalAlpha = CELL_OPACITY;
  context.strokeStyle = theme.oceanShadow;
  context.lineWidth = 0.5;
  for (const cell of model.cells.values()) {
    if (geoDistance(cap.center, cell.center) - reach > cap.radius) continue;
    context.beginPath();
    path(cell.outline);
    context.fillStyle = model.color(cell.density);
    context.fill();
    context.stroke();
  }
  context.globalAlpha = 1;
}

export function outlineCell(context: CanvasRenderingContext2D, frame: GlobeFrame, cell: DensityCell): void {
  context.beginPath();
  geoPath(frame.projection, context)(cell.outline);
  context.strokeStyle = theme.highlight;
  context.lineWidth = 2;
  context.stroke();
}
