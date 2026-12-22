import { TRANSITION } from "./transition";

export const DRAW_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 velocity;
layout(location = 2) in vec4 pointA;
layout(location = 3) in vec4 pointB;
layout(location = 4) in vec3 colorA;
layout(location = 5) in vec3 colorB;
layout(location = 6) in float seed;

uniform float progress, cameraDistance, canvasHeight, aspect, time;
uniform vec2 breatheOn;     // for shapes A and B
uniform vec3 background;

out vec3 pixelColor;
${TRANSITION}

void main() {
  float t = transition(seed, progress);
  float perspective = cameraDistance / max(0.25, cameraDistance - position.z);
  gl_Position = vec4(position.x * perspective / aspect, position.y * perspective,
                     clamp(-position.z * 0.12, -0.98, 0.98), 1.0);

  float breathing = breatheOn.x * (1.0 - t) + breatheOn.y * t;
  float breath = 1.0 - breathing * 0.2 * pow(
    0.5 + 0.5 * sin(position.x * 3.0 + position.y * 2.0 - time * 0.9 + sin(position.y * 5.0 + time * 0.4)), 6.0);
  gl_PointSize = max(1.0, mix(pointA.w, pointB.w, t) * canvasHeight * 0.5 * perspective * breath);

  vec3 color = mix(colorA, colorB, t);
  float speed = min(1.0, length(velocity) * 0.22);
  color = mix(color, vec3(1.0, 0.93, 0.72), speed * 0.55);
  float fog = smoothstep(-1.2, -7.0, position.z);
  pixelColor = mix(color * (1.0 + clamp(position.z, -0.6, 0.6) * 0.35), background, fog);
}`;

export const DRAW_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 pixelColor;
out vec4 color;
void main() { color = vec4(pixelColor, 1.0); }`;
