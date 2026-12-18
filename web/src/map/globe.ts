import { geoOrthographic, geoRotation, type GeoProjection } from 'd3';

export type Rotation = readonly [lambda: number, phi: number];

export interface GlobeView {
  rotation: Rotation;
  zoom: number;
}

export const INITIAL_VIEW: GlobeView = { rotation: [-140, -15], zoom: 1 };
/** At the deepest zoom one pixel is about 300 m, close to the detail of the 10m coastline. */
export const ZOOM_RANGE = { min: 1, max: 64 } as const;

const EDGE_PADDING = 24;
const CLIP_MARGIN = 8;
const RADIANS = Math.PI / 180;
const MAX_TILT = 89;
/** Keeps horizontal panning from spinning out of control near the poles. */
const MIN_PAN_COSINE = 0.25;
const ANCHOR_ITERATIONS = 3;

export interface GlobeFrame {
  width: number;
  height: number;
  center: readonly [number, number];
  scale: number;
  /** Column-major 3×3 rotation, shared by the WebGL shader and hit testing so both match d3's projection. */
  matrix: Float32Array;
  projection: GeoProjection;
}

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export function globeFrame(view: GlobeView, width: number, height: number): GlobeFrame {
  const scale = Math.max(Math.min(width, height) / 2 - EDGE_PADDING, 1) * view.zoom;
  const center = [width / 2, height / 2] as const;
  const projection = geoOrthographic()
    .rotate([view.rotation[0], view.rotation[1]])
    .translate([center[0], center[1]])
    .scale(scale)
    .clipAngle(90)
    .clipExtent([[-CLIP_MARGIN, -CLIP_MARGIN], [width + CLIP_MARGIN, height + CLIP_MARGIN]])
    .precision(0.3);
  return { width, height, center, scale, matrix: rotationMatrix(view.rotation), projection };
}

export function toCartesian(lon: number, lat: number): [number, number, number] {
  const lambda = lon * RADIANS;
  const phi = lat * RADIANS;
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
}

export function rotationMatrix([lambda, phi]: Rotation): Float32Array {
  const rotate = geoRotation([lambda, phi]);
  const axes: [number, number][] = [[0, 0], [90, 0], [0, 90]];
  return Float32Array.from(axes.flatMap((axis) => toCartesian(...rotate(axis))));
}

/** Orthographic projection of a unit vector: the rotated x axis points at the viewer. */
export function projectPoint({ matrix: m, center, scale }: GlobeFrame, x: number, y: number, z: number): ScreenPoint {
  const towardsViewer = m[0] * x + m[3] * y + m[6] * z;
  const right = m[1] * x + m[4] * y + m[7] * z;
  const up = m[2] * x + m[5] * y + m[8] * z;
  return { x: center[0] + scale * right, y: center[1] - scale * up, visible: towardsViewer > 0 };
}

/** Rotates the globe so the surface under the pointer follows a drag of dx, dy pixels. */
export function panByPixels([lambda, phi]: Rotation, scale: number, dx: number, dy: number): Rotation {
  const degreesPerPixel = 1 / (scale * RADIANS);
  const latitudeStretch = 1 / Math.max(Math.cos(phi * RADIANS), MIN_PAN_COSINE);
  return [lambda + dx * degreesPerPixel * latitudeStretch, clamp(phi - dy * degreesPerPixel, -MAX_TILT, MAX_TILT)];
}

/** Changes the zoom while keeping the point under the pointer where it is, as maps do. */
export function zoomTowards(view: GlobeView, frame: GlobeFrame, zoom: number, pointer: readonly [number, number]): GlobeView {
  if (zoom === view.zoom) return view;
  let zoomed: GlobeView = { ...view, zoom };
  const offGlobe = Math.hypot(pointer[0] - frame.center[0], pointer[1] - frame.center[1]) >= frame.scale;
  const anchor = offGlobe ? null : frame.projection.invert?.([pointer[0], pointer[1]]);
  if (!anchor) return zoomed;

  for (let i = 0; i < ANCHOR_ITERATIONS; i++) {
    const next = globeFrame(zoomed, frame.width, frame.height);
    const projected = next.projection(anchor);
    if (!projected) break;
    zoomed = { ...zoomed, rotation: panByPixels(zoomed.rotation, next.scale, pointer[0] - projected[0], pointer[1] - projected[1]) };
  }
  return zoomed;
}

export function clampZoom(zoom: number): number {
  return clamp(zoom, ZOOM_RANGE.min, ZOOM_RANGE.max);
}

export interface SphericalCap {
  center: [lon: number, lat: number];
  /** Angular radius in radians. */
  radius: number;
}

/** The part of the globe that can be inside the viewport: everything when zoomed out, a small cap when zoomed in. */
export function visibleCap({ width, height, scale, projection }: GlobeFrame): SphericalCap {
  const [lambda, phi] = projection.rotate();
  const halfDiagonal = Math.hypot(width, height) / 2;
  return { center: [-lambda, -phi], radius: Math.asin(Math.min(halfDiagonal / scale, 1)) };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
