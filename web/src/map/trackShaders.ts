export const TRACK_ATTRIBUTES = { corner: 0, from: 1, to: 2, days: 3, intensity: 4 } as const;

/** Lines are feathered by this many pixels on each side, which is their antialiasing. */
const FEATHER = '1.0';

export const trackVertexShader = /* glsl */ `#version 300 es
precision highp float;

layout(location = ${TRACK_ATTRIBUTES.corner}) in vec2 a_corner;
layout(location = ${TRACK_ATTRIBUTES.from}) in vec3 a_from;
layout(location = ${TRACK_ATTRIBUTES.to}) in vec3 a_to;
layout(location = ${TRACK_ATTRIBUTES.days}) in vec2 a_days;
layout(location = ${TRACK_ATTRIBUTES.intensity}) in vec2 a_intensity;

uniform mat3 u_rotation;
uniform vec2 u_center;
uniform float u_scale;
uniform vec2 u_viewport;
uniform bool u_animated;
uniform float u_now;
uniform float u_visibleDays;
uniform float u_fadeDays;
uniform float u_traceOpacity;
uniform float u_staticOpacity;
uniform vec2 u_width;

out float v_across;
out float v_halfWidth;
out float v_opacity;

const float LIMB_FADE = 0.12;

vec2 toScreen(vec3 rotated) {
  return u_center + u_scale * vec2(rotated.y, -rotated.z);
}

void main() {
  // While the storm is on this segment, the line only reaches as far as the storm.
  float reveal = u_animated ? clamp((u_now - a_days.x) / max(a_days.y - a_days.x, 1e-4), 0.0, 1.0) : 1.0;
  vec3 from = u_rotation * a_from;
  vec3 to = u_rotation * normalize(mix(a_from, a_to, reveal));

  float opacity = u_staticOpacity;
  if (u_animated) {
    float sinceDrawn = u_now - a_days.y;
    opacity = u_now < a_days.x ? 0.0 : mix(1.0, u_traceOpacity, clamp((sinceDrawn - u_visibleDays) / u_fadeDays, 0.0, 1.0));
  }
  opacity *= smoothstep(0.0, LIMB_FADE, min(from.x, to.x));

  vec2 start = toScreen(from);
  vec2 end = toScreen(to);
  vec2 along = end - start;
  float segmentLength = length(along);
  vec2 direction = segmentLength > 1e-3 ? along / segmentLength : vec2(1.0, 0.0);
  float t = a_corner.x * 0.5 + 0.5;
  float intensity = mix(a_intensity.x, mix(a_intensity.x, a_intensity.y, reveal), t);
  float halfWidth = 0.5 * mix(u_width.x, u_width.y, intensity);
  vec2 screen = mix(start, end, t) + vec2(-direction.y, direction.x) * a_corner.y * (halfWidth + ${FEATHER});
  vec2 clip = screen / u_viewport * 2.0 - 1.0;

  bool visible = opacity > 0.0 && segmentLength > 1e-3;
  gl_Position = visible ? vec4(clip.x, -clip.y, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  v_across = a_corner.y * (halfWidth + ${FEATHER});
  v_halfWidth = halfWidth;
  v_opacity = opacity;
}
`;

export const trackFragmentShader = /* glsl */ `#version 300 es
precision mediump float;

uniform vec3 u_color;

in float v_across;
in float v_halfWidth;
in float v_opacity;

out vec4 outColor;

void main() {
  float alpha = clamp(v_halfWidth + 0.5 - abs(v_across), 0.0, 1.0) * v_opacity;
  if (alpha < 0.002) discard;
  outColor = vec4(u_color * alpha, alpha);
}
`;
