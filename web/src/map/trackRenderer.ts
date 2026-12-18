import { rgb } from 'd3';
import type { AnimationConfig } from '../layers/animation';
import { tracksOf } from '../layers/tracks';
import type { HazardLayer, Track } from '../layers/types';
import { DAY_MS } from '../time/timeRange';
import { toCartesian, type GlobeFrame } from './globe';
import { TRACK_ATTRIBUTES, trackFragmentShader, trackVertexShader } from './trackShaders';
import { bindQuadCorners, linkProgram, uniformLookup } from './webgl';

/** from (3), to (3), start and end day (2), intensity at start and end (2). */
export const FLOATS_PER_SEGMENT = 10;
const BYTES_PER_SEGMENT = FLOATS_PER_SEGMENT * Float32Array.BYTES_PER_ELEMENT;

/** Track line width in pixels at intensity 0 and 1, before the user's width setting. */
export const TRACK_WIDTH = { min: 0.8, max: 4 } as const;

/** Every stretch between two positions of every track, ordered by when the hazard set off along it. */
export interface Segments {
  data: Float32Array;
  startTimes: Float64Array;
  tracks: readonly Track[];
}

export interface TrackDrawSettings {
  color: string;
  animated: boolean;
  nowDays: number;
  visibleDays: number;
  fadeDays: number;
  traceOpacity: number;
  staticOpacity: number;
  width: { min: number; max: number };
}

interface Segment {
  track: Track;
  index: number;
}

/** Days are counted from the start of the time window, as for events. */
export function packSegments(layer: HazardLayer, animation: AnimationConfig, epoch: number): Segments {
  const segments: Segment[] = tracksOf(layer).flatMap((track) =>
    track.points.slice(1).map((_, index): Segment => ({ track, index })));
  segments.sort((a, b) => a.track.points[a.index].time - b.track.points[b.index].time);

  const data = new Float32Array(segments.length * FLOATS_PER_SEGMENT);
  segments.forEach(({ track, index }, i) => {
    const from = track.points[index];
    const to = track.points[index + 1];
    const offset = i * FLOATS_PER_SEGMENT;
    data.set(toCartesian(from.lon, from.lat), offset);
    data.set(toCartesian(to.lon, to.lat), offset + 3);
    data[offset + 6] = (from.time - epoch) / DAY_MS;
    data[offset + 7] = (to.time - epoch) / DAY_MS;
    data[offset + 8] = animation.intensity(from);
    data[offset + 9] = animation.intensity(to);
  });
  return {
    data,
    startTimes: Float64Array.from(segments, ({ track, index }) => track.points[index].time),
    tracks: segments.map(({ track }) => track),
  };
}

/** Draws tracks as instanced quads, one per segment, feathered at the edges. */
export class TrackRenderer {
  private readonly program: WebGLProgram;
  private readonly vertexArray: WebGLVertexArrayObject;
  private readonly uniform: (name: string) => WebGLUniformLocation | null;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = linkProgram(gl, trackVertexShader, trackFragmentShader);
    this.uniform = uniformLookup(gl, this.program);
    this.vertexArray = gl.createVertexArray();
    gl.bindVertexArray(this.vertexArray);
    bindQuadCorners(gl, TRACK_ATTRIBUTES.corner);
    for (const location of [TRACK_ATTRIBUTES.from, TRACK_ATTRIBUTES.to, TRACK_ATTRIBUTES.days, TRACK_ATTRIBUTES.intensity]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(null);
  }

  createBuffer(segments: Segments): WebGLBuffer {
    const gl = this.gl;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, segments.data, gl.STATIC_DRAW);
    return buffer;
  }

  deleteBuffer(buffer: WebGLBuffer): void {
    this.gl.deleteBuffer(buffer);
  }

  draw(buffer: WebGLBuffer, [from, to]: [number, number], frame: GlobeFrame, settings: TrackDrawSettings): void {
    if (to <= from) return;
    const gl = this.gl;
    const color = rgb(settings.color);

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vertexArray);
    gl.uniformMatrix3fv(this.uniform('u_rotation'), false, frame.matrix);
    gl.uniform2f(this.uniform('u_center'), frame.center[0], frame.center[1]);
    gl.uniform1f(this.uniform('u_scale'), frame.scale);
    gl.uniform2f(this.uniform('u_viewport'), frame.width, frame.height);
    gl.uniform3f(this.uniform('u_color'), color.r / 255, color.g / 255, color.b / 255);
    gl.uniform1i(this.uniform('u_animated'), settings.animated ? 1 : 0);
    gl.uniform1f(this.uniform('u_now'), settings.nowDays);
    gl.uniform1f(this.uniform('u_visibleDays'), settings.visibleDays);
    gl.uniform1f(this.uniform('u_fadeDays'), Math.max(settings.fadeDays, 1e-6));
    gl.uniform1f(this.uniform('u_traceOpacity'), settings.traceOpacity);
    gl.uniform1f(this.uniform('u_staticOpacity'), settings.staticOpacity);
    gl.uniform2f(this.uniform('u_width'), settings.width.min, settings.width.max);

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const offset = from * BYTES_PER_SEGMENT;
    gl.vertexAttribPointer(TRACK_ATTRIBUTES.from, 3, gl.FLOAT, false, BYTES_PER_SEGMENT, offset);
    gl.vertexAttribPointer(TRACK_ATTRIBUTES.to, 3, gl.FLOAT, false, BYTES_PER_SEGMENT, offset + 12);
    gl.vertexAttribPointer(TRACK_ATTRIBUTES.days, 2, gl.FLOAT, false, BYTES_PER_SEGMENT, offset + 24);
    gl.vertexAttribPointer(TRACK_ATTRIBUTES.intensity, 2, gl.FLOAT, false, BYTES_PER_SEGMENT, offset + 32);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
    gl.bindVertexArray(null);
  }
}
