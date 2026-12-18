import { geoDistance } from 'd3';
import { describe, expect, it } from 'vitest';
import { globeFrame, panByPixels, projectPoint, toCartesian, visibleCap, zoomTowards } from './globe';

describe('projectPoint', () => {
  const view = { rotation: [-140, -15] as const, zoom: 1.7 };
  const frame = globeFrame(view, 900, 600);
  const viewCenter: [number, number] = [140, 15];
  const samples: [number, number][] = [[142.4, 38.3], [-72.7, -35.8], [95.9, 3.3], [0, 0], [-155.3, 19.4], [12.5, 41.9]];

  it.each(samples)('matches d3 for (%d, %d)', (lon, lat) => {
    const point = projectPoint(frame, ...toCartesian(lon, lat));
    const [x, y] = frame.projection([lon, lat])!;
    expect(point.x).toBeCloseTo(x, 3);
    expect(point.y).toBeCloseTo(y, 3);
    expect(point.visible).toBe(geoDistance([lon, lat], viewCenter) < Math.PI / 2);
  });
});

describe('panByPixels', () => {
  it('moves the point at the centre of the view along with the drag', () => {
    const view = { rotation: [-20, -60] as const, zoom: 12 };
    const frame = globeFrame(view, 800, 600);
    const centre = frame.projection.invert!([400, 300])!;
    const dragged = globeFrame({ ...view, rotation: panByPixels(view.rotation, frame.scale, 30, -20) }, 800, 600);
    const [x, y] = dragged.projection(centre)!;
    expect(x).toBeCloseTo(430, 0);
    expect(y).toBeCloseTo(280, 0);
  });

  it('stops tilting just before the poles', () => {
    expect(panByPixels([0, 80], 300, 0, -1000)[1]).toBe(89);
  });
});

describe('zoomTowards', () => {
  const view = { rotation: [-140, -15] as const, zoom: 2 };
  const frame = globeFrame(view, 1000, 600);

  it('keeps the place under the pointer in place', () => {
    const pointer = [640, 220] as const;
    const anchor = frame.projection.invert!([...pointer])!;
    const zoomed = globeFrame(zoomTowards(view, frame, 3, pointer), 1000, 600);
    const [x, y] = zoomed.projection(anchor)!;
    expect(Math.hypot(x - pointer[0], y - pointer[1])).toBeLessThan(1);
  });

  it('zooms around the centre when the pointer is off the globe', () => {
    expect(zoomTowards(view, frame, 3, [5, 5])).toEqual({ ...view, zoom: 3 });
  });
});

describe('visibleCap', () => {
  it('covers the whole facing hemisphere when the globe fits on screen', () => {
    const cap = visibleCap(globeFrame({ rotation: [-140, -15], zoom: 1 }, 1000, 600));
    expect(cap.center[0]).toBeCloseTo(140);
    expect(cap.center[1]).toBeCloseTo(15);
    expect(cap.radius).toBeCloseTo(Math.PI / 2);
  });

  it('shrinks to the area around the view centre when zoomed in', () => {
    const frame = globeFrame({ rotation: [-140, -15], zoom: 40 }, 1000, 600);
    const corner = frame.projection.invert!([0, 0])!;
    const cap = visibleCap(frame);
    expect(cap.radius).toBeLessThan(0.1);
    expect(geoDistance(cap.center, corner)).toBeCloseTo(cap.radius, 3);
  });
});
