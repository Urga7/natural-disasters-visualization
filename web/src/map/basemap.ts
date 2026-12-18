import { geoArea, geoCentroid, geoDistance, geoGraticule10, geoPath } from 'd3';
import type { Geometry, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import coarseLandTopology from 'world-atlas/land-110m.json';
import mediumLandTopology from 'world-atlas/land-50m.json';
import { theme } from '../theme';
import { visibleCap, type GlobeFrame } from './globe';

export type BasemapDetail = 'coarse' | 'medium' | 'fine';

const DETAILS: readonly BasemapDetail[] = ['coarse', 'medium', 'fine'];

/** While the globe moves, only a coastline cheap enough to redraw every frame; the detailed one once it rests. */
const MEDIUM_WHILE_MOVING_FROM_ZOOM = 2.5;
const FINE_AT_REST_FROM_ZOOM = 5;

const ATMOSPHERE_WIDTH = 0.08;
const LIGHT_OFFSET = 0.35;

/** One landmass with a bounding cap, so landmasses outside the view can be skipped without projecting them. */
interface Landmass {
  geometry: Polygon;
  center: [number, number];
  radius: number;
}

const land: Partial<Record<BasemapDetail, readonly Landmass[]>> = {
  coarse: landmasses(coarseLandTopology),
  medium: landmasses(mediumLandTopology),
};

let fineLandRequest: Promise<void> | null = null;

export function basemapDetail(zoom: number, moving: boolean): BasemapDetail {
  if (moving) return zoom < MEDIUM_WHILE_MOVING_FROM_ZOOM ? 'coarse' : 'medium';
  return zoom < FINE_AT_REST_FROM_ZOOM ? 'medium' : 'fine';
}

export function isDetailLoaded(detail: BasemapDetail): boolean {
  return land[detail] !== undefined;
}

/** The 10m coastline is 3 MB, so it is only downloaded once someone zooms in far enough to see the difference. */
export function loadFineLand(): Promise<void> {
  fineLandRequest ??= import('world-atlas/land-10m.json').then((module) => {
    land.fine = landmasses(module.default);
  });
  return fineLandRequest;
}

export function drawBasemap(context: CanvasRenderingContext2D, frame: GlobeFrame, detail: BasemapDetail): void {
  const { projection, center: [x, y], scale: radius } = frame;
  const path = geoPath(projection, context);

  const atmosphere = context.createRadialGradient(x, y, radius, x, y, radius * (1 + ATMOSPHERE_WIDTH));
  atmosphere.addColorStop(0, theme.atmosphere);
  atmosphere.addColorStop(1, 'transparent');
  context.fillStyle = atmosphere;
  context.beginPath();
  context.arc(x, y, radius * (1 + ATMOSPHERE_WIDTH), 0, 2 * Math.PI);
  context.fill();

  const lightX = x - radius * LIGHT_OFFSET;
  const lightY = y - radius * LIGHT_OFFSET;
  const ocean = context.createRadialGradient(lightX, lightY, radius * 0.1, x, y, radius);
  ocean.addColorStop(0, theme.oceanLit);
  ocean.addColorStop(0.7, theme.ocean);
  ocean.addColorStop(1, theme.oceanShadow);
  context.fillStyle = ocean;
  context.beginPath();
  path({ type: 'Sphere' });
  context.fill();

  context.beginPath();
  path(geoGraticule10());
  context.strokeStyle = theme.graticule;
  context.lineWidth = 0.5;
  context.stroke();

  const cap = visibleCap(frame);
  context.beginPath();
  for (const landmass of bestLoadedLand(detail)) {
    if (geoDistance(cap.center, landmass.center) - landmass.radius < cap.radius) path(landmass.geometry);
  }
  context.fillStyle = theme.land;
  context.fill();
}

function bestLoadedLand(detail: BasemapDetail): readonly Landmass[] {
  for (let i = DETAILS.indexOf(detail); i >= 0; i--) {
    const loaded = land[DETAILS[i]];
    if (loaded) return loaded;
  }
  throw new Error('The coarse coastline is bundled and always loaded.');
}

function landmasses(json: unknown): Landmass[] {
  const topology = json as Topology<{ land: GeometryCollection }>;
  const { features } = feature(topology, topology.objects.land);
  return features.flatMap(({ geometry }) => polygons(geometry)).map(withLandInside).map((polygon) => {
    const center = geoCentroid(polygon);
    const radius = polygon.coordinates[0].reduce((farthest, point) => Math.max(farthest, geoDistance(center, [point[0], point[1]])), 0);
    return { geometry: polygon, center, radius };
  });
}

/**
 * A few tiny islands in the 10m data are wound the wrong way round, which d3 reads as "the whole globe except this
 * island" and paints everything as land. No landmass is bigger than a hemisphere, so those are flipped.
 */
export function withLandInside(polygon: Polygon): Polygon {
  if (geoArea(polygon) <= 2 * Math.PI) return polygon;
  return { type: 'Polygon', coordinates: polygon.coordinates.map((ring) => [...ring].reverse()) };
}

function polygons(geometry: Geometry | null): Polygon[] {
  if (geometry?.type === 'Polygon') return [geometry];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }));
  return [];
}
