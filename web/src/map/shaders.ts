import { ATLAS, LEVEL_THRESHOLDS } from './crackAtlas';

const float = (value: number) => value.toFixed(4);

/** Strong events are drawn in a second pass, so they stay on top of the swarm of weaker events around them (aftershocks). */
export const STRONG_INTENSITY = 0.5;

export const ATTRIBUTES = { corner: 0, position: 1, day: 2, intensity: 3, seed: 4 } as const;

export const vertexShader = /* glsl */ `#version 300 es
precision highp float;

layout(location = ${ATTRIBUTES.corner}) in vec2 a_corner;
layout(location = ${ATTRIBUTES.position}) in vec3 a_position;
layout(location = ${ATTRIBUTES.day}) in float a_day;
layout(location = ${ATTRIBUTES.intensity}) in float a_intensity;
layout(location = ${ATTRIBUTES.seed}) in float a_seed;

uniform mat3 u_rotation;
uniform vec2 u_center;
uniform float u_scale;
uniform vec2 u_viewport;
uniform bool u_animated;
uniform float u_now;
uniform float u_appearDays;
uniform float u_visibleDays;
uniform float u_fadeDays;
uniform float u_traceOpacity;
uniform float u_staticOpacity;
uniform vec3 u_size;
uniform bool u_strongPass;

out vec2 v_uv;
out vec2 v_cell;
out float v_opacity;
out float v_growth;
out float v_flash;
out float v_north;

const float LIMB_FADE = 0.12;

vec2 atlasCell(float intensity, float seed) {
  float level = intensity < ${float(LEVEL_THRESHOLDS[0])} ? 0.0 : intensity < ${float(LEVEL_THRESHOLDS[1])} ? 1.0 : intensity < ${float(LEVEL_THRESHOLDS[2])} ? 2.0 : 3.0;
  float variant = floor(fract(seed * 7.31) * ${float(ATLAS.variants)});
  return vec2(variant, level);
}

void main() {
  vec3 rotated = u_rotation * a_position;
  float age = u_now - a_day;
  float growth = 1.0;
  float opacity = u_staticOpacity;
  if (u_animated) {
    bool happened = age >= 0.0;
    growth = happened ? clamp(age / u_appearDays, 0.0, 1.0) : 0.0;
    opacity = happened ? mix(1.0, u_traceOpacity, clamp((age - u_visibleDays) / u_fadeDays, 0.0, 1.0)) : 0.0;
  }
  opacity *= smoothstep(0.0, LIMB_FADE, rotated.x);
  bool strong = a_intensity >= ${float(STRONG_INTENSITY)};
  if (strong != u_strongPass) opacity = 0.0;

  float size = mix(u_size.x, u_size.y, pow(a_intensity, u_size.z));
  float angle = a_seed * 6.2831853;
  mat2 spin = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  vec2 screen = u_center + u_scale * vec2(rotated.y, -rotated.z) + spin * a_corner * size * 0.5;
  vec2 clip = screen / u_viewport * 2.0 - 1.0;

  gl_Position = opacity > 0.0 ? vec4(clip.x, -clip.y, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  v_uv = a_corner * 0.5 + 0.5;
  v_cell = atlasCell(a_intensity, a_seed);
  v_opacity = opacity;
  v_growth = growth;
  v_flash = (1.0 - growth) * mix(0.15, 0.9, a_intensity);
  v_north = a_position.z >= 0.0 ? 1.0 : 0.0;
}
`;

export const fragmentShader = /* glsl */ `#version 300 es
precision mediump float;

uniform sampler2D u_atlas;
uniform int u_glyph;
uniform float u_spinPhase;
uniform vec3 u_color;

in vec2 v_uv;
in vec2 v_cell;
in float v_opacity;
in float v_growth;
in float v_flash;
in float v_north;

out vec4 outColor;

const int CIRCLE = 0;
const int CRACK = 1;

const float EDGE = 0.06;

float crackCoverage() {
  vec4 texel = texture(u_atlas, (v_cell + v_uv) / vec2(${float(ATLAS.variants)}, ${float(ATLAS.levels)}));
  float reach = v_growth * (1.0 + EDGE);
  return texel.a * (1.0 - smoothstep(reach - EDGE, reach, texel.r));
}

float circleCoverage() {
  float distanceFromCenter = length(v_uv * 2.0 - 1.0);
  return 1.0 - smoothstep(v_growth - EDGE, v_growth, distanceFromCenter);
}

// Two logarithmic spiral arms around an eye. Northern storms turn counterclockwise; southern ones are mirrored, which
// also reverses their turn.
float cycloneCoverage() {
  vec2 p = v_uv * 2.0 - 1.0;
  p.y = -p.y;
  if (v_north < 0.5) p.x = -p.x;
  float radius = length(p) / max(v_growth, 0.01);
  float arms = 0.5 + 0.5 * cos(2.0 * (atan(p.y, p.x) - u_spinPhase) + 6.0 * log(radius + 0.04));
  float bands = smoothstep(0.3, 0.8, arms) * (1.0 - smoothstep(0.45, 1.0, radius));
  float eyewall = smoothstep(0.08, 0.15, radius) * (1.0 - smoothstep(0.17, 0.3, radius));
  return max(bands * 0.85, eyewall);
}

void main() {
  float coverage = u_glyph == CRACK ? crackCoverage() : u_glyph == CIRCLE ? circleCoverage() : cycloneCoverage();
  float alpha = coverage * v_opacity;
  if (alpha < 0.002) discard;
  vec3 color = mix(u_color, vec3(1.0), v_flash);
  outColor = vec4(color * alpha, alpha);
}
`;
