import { rgb } from 'd3';
import type { AnimationConfig } from '../layers/animation';
import type { HazardEvent, HazardLayer } from '../layers/types';
import { DAY_MS } from '../time/timeRange';
import { createCrackAtlas } from './crackAtlas';
import { toCartesian, type GlobeFrame } from './globe';
import { ATTRIBUTES, fragmentShader, vertexShader } from './shaders';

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

export class EventRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vertexArray: WebGLVertexArrayObject;
  private readonly uniforms: Map<string, WebGLUniformLocation | null>;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error('This browser does not support WebGL 2, which the map needs.');
    this.gl = gl;
    this.program = linkProgram(gl, vertexShader, fragmentShader);
    this.uniforms = new Map();
    this.vertexArray = gl.createVertexArray();

    gl.bindVertexArray(this.vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(ATTRIBUTES.corner);
    gl.vertexAttribPointer(ATTRIBUTES.corner, 2, gl.FLOAT, false, 0, 0);
    for (const location of [ATTRIBUTES.position, ATTRIBUTES.day, ATTRIBUTES.intensity, ATTRIBUTES.seed]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribDivisor(location, 1);
    }

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, createCrackAtlas());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    gl.useProgram(this.program);
    gl.uniform1i(this.uniform('u_atlas'), 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  createBuffer(data: Float32Array): EventBuffer {
    const gl = this.gl;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, count: data.length / FLOATS_PER_EVENT };
  }

  deleteBuffer({ buffer }: EventBuffer): void {
    this.gl.deleteBuffer(buffer);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(height * pixelRatio);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  beginFrame(frame: GlobeFrame): void {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix3fv(this.uniform('u_rotation'), false, frame.matrix);
    gl.uniform2f(this.uniform('u_center'), frame.center[0], frame.center[1]);
    gl.uniform1f(this.uniform('u_scale'), frame.scale);
    gl.uniform2f(this.uniform('u_viewport'), frame.width, frame.height);
  }

  draw({ buffer }: EventBuffer, [from, to]: [number, number], settings: DrawSettings): void {
    if (to <= from) return;
    const gl = this.gl;
    const { animation } = settings;
    const color = rgb(settings.color);

    gl.uniform3f(this.uniform('u_color'), color.r / 255, color.g / 255, color.b / 255);
    gl.uniform1i(this.uniform('u_crack'), animation.glyph === 'crack' ? 1 : 0);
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
  }

  private uniform(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.program, name));
    return this.uniforms.get(name)!;
  }
}

function linkProgram(gl: WebGL2RenderingContext, vertexSource: string, fragmentSource: string): WebGLProgram {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Shader link failed');
  return program;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compile failed');
  return shader;
}

/** Seeded by the event itself rather than its position, so filtering events out doesn't reshuffle the others' cracks. */
function eventSeed({ time, lon, lat }: HazardEvent): number {
  const key = Math.imul(Math.floor(time / 1000), 31) ^ Math.round(lon * 1000) ^ Math.imul(Math.round(lat * 1000), 7);
  return (Math.imul(key, 2_654_435_761) >>> 0) / 4_294_967_296;
}
