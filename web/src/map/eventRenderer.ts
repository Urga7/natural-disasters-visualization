import { rgb } from 'd3';
import type { AnimationConfig, Glyph } from '../layers/animation';
import type { HazardEvent, HazardLayer } from '../layers/types';
import { DAY_MS } from '../time/timeRange';
import { createCrackAtlas } from './crackAtlas';
import { toCartesian, type GlobeFrame } from './globe';
import { ATTRIBUTES, fragmentShader, vertexShader } from './shaders';
import { bindQuadCorners, linkProgram, uniformLookup } from './webgl';

export const FLOATS_PER_EVENT = 6;
const BYTES_PER_EVENT = FLOATS_PER_EVENT * Float32Array.BYTES_PER_ELEMENT;

export interface EventBuffer {
  buffer: WebGLBuffer;
  count: number;
}

export interface DrawSettings {
  color: string;
  animation: AnimationConfig;
  animated: boolean;
  nowDays: number;
  appearDays: number;
  visibleDays: number;
  fadeDays: number;
  staticOpacity: number;
  strongPass: boolean;
  /** Turns storm glyphs; radians, advancing with wall-clock time. */
  spinPhase: number;
}

/** Days are counted from the start of the time window: epoch milliseconds lose too much precision as 32-bit floats. */
export function packEvents(layer: HazardLayer, epoch: number): Float32Array {
  const data = new Float32Array(layer.events.length * FLOATS_PER_EVENT);
  layer.events.forEach((event, i) => {
    const offset = i * FLOATS_PER_EVENT;
    data.set(toCartesian(event.lon, event.lat), offset);
    data[offset + 3] = (event.time - epoch) / DAY_MS;
    data[offset + 4] = layer.definition.animation.intensity(event);
    data[offset + 5] = eventSeed(event);
  });
  return data;
}

const GLYPH_CODES: Record<Glyph, number> = { circle: 0, crack: 1, cyclone: 2 };

/** Draws point glyphs (circles, cracks, storms) as instanced quads. */
export class EventRenderer {
  private readonly program: WebGLProgram;
  private readonly vertexArray: WebGLVertexArrayObject;
  private readonly atlas: WebGLTexture;
  private readonly uniform: (name: string) => WebGLUniformLocation | null;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.program = linkProgram(gl, vertexShader, fragmentShader);
    this.uniform = uniformLookup(gl, this.program);
    this.vertexArray = gl.createVertexArray();

    gl.bindVertexArray(this.vertexArray);
    bindQuadCorners(gl, ATTRIBUTES.corner);
    for (const location of [ATTRIBUTES.position, ATTRIBUTES.day, ATTRIBUTES.intensity, ATTRIBUTES.seed]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(null);

    this.atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, createCrackAtlas());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  createBuffer(data: Float32Array, usage: GLenum = this.gl.STATIC_DRAW): EventBuffer {
    const gl = this.gl;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return { buffer, count: data.length / FLOATS_PER_EVENT };
  }

  /** For glyphs that change every frame, such as storms moving along their tracks. */
  updateBuffer(target: EventBuffer, data: Float32Array): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    target.count = data.length / FLOATS_PER_EVENT;
  }

  deleteBuffer({ buffer }: EventBuffer): void {
    this.gl.deleteBuffer(buffer);
  }

  draw({ buffer }: EventBuffer, [from, to]: [number, number], frame: GlobeFrame, settings: DrawSettings): void {
    if (to <= from) return;
    const gl = this.gl;
    const { animation } = settings;
    const color = rgb(settings.color);

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vertexArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(this.uniform('u_atlas'), 0);
    gl.uniformMatrix3fv(this.uniform('u_rotation'), false, frame.matrix);
    gl.uniform2f(this.uniform('u_center'), frame.center[0], frame.center[1]);
    gl.uniform1f(this.uniform('u_scale'), frame.scale);
    gl.uniform2f(this.uniform('u_viewport'), frame.width, frame.height);
    gl.uniform3f(this.uniform('u_color'), color.r / 255, color.g / 255, color.b / 255);
    gl.uniform1i(this.uniform('u_glyph'), GLYPH_CODES[animation.glyph]);
    gl.uniform1f(this.uniform('u_spinPhase'), settings.spinPhase);
    gl.uniform3f(this.uniform('u_size'), animation.size.min, animation.size.max, animation.size.exponent);
    gl.uniform1i(this.uniform('u_animated'), settings.animated ? 1 : 0);
    gl.uniform1f(this.uniform('u_now'), settings.nowDays);
    gl.uniform1f(this.uniform('u_appearDays'), Math.max(settings.appearDays, 1e-6));
    gl.uniform1f(this.uniform('u_visibleDays'), settings.visibleDays);
    gl.uniform1f(this.uniform('u_fadeDays'), Math.max(settings.fadeDays, 1e-6));
    gl.uniform1f(this.uniform('u_traceOpacity'), animation.traceOpacity);
    gl.uniform1f(this.uniform('u_staticOpacity'), settings.staticOpacity);
    gl.uniform1i(this.uniform('u_strongPass'), settings.strongPass ? 1 : 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const offset = from * BYTES_PER_EVENT;
    gl.vertexAttribPointer(ATTRIBUTES.position, 3, gl.FLOAT, false, BYTES_PER_EVENT, offset);
    gl.vertexAttribPointer(ATTRIBUTES.day, 1, gl.FLOAT, false, BYTES_PER_EVENT, offset + 12);
    gl.vertexAttribPointer(ATTRIBUTES.intensity, 1, gl.FLOAT, false, BYTES_PER_EVENT, offset + 16);
    gl.vertexAttribPointer(ATTRIBUTES.seed, 1, gl.FLOAT, false, BYTES_PER_EVENT, offset + 20);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
    gl.bindVertexArray(null);
  }
}

/** Seeded by the event itself rather than its position, so filtering events out doesn't reshuffle the others' cracks. */
export function eventSeed({ time, lon, lat }: HazardEvent): number {
  const key = Math.imul(Math.floor(time / 1000), 31) ^ Math.round(lon * 1000) ^ Math.imul(Math.round(lat * 1000), 7);
  return (Math.imul(key, 2_654_435_761) >>> 0) / 4_294_967_296;
}
