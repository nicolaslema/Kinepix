import { TRANSITION } from "./transition";

/** Moves every pixel one step. Runs on the GPU through transform feedback. */
export const SIMULATE_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 velocity;
layout(location = 2) in vec4 pointA;
layout(location = 3) in vec4 pointB;
layout(location = 6) in float seed;

uniform float progress, dt, time, cameraDistance;
uniform vec2 tilt;
uniform vec4 pointer;       // position and velocity
uniform float pointerOn;
uniform vec3 pulses[4];     // position and age; negative when inactive
uniform vec4 motionA;       // tilt x, tilt y, spin, pitch
uniform vec4 motionB;
uniform vec2 wavesOn;       // for shapes A and B
uniform float instant;      // reduced motion: go straight to the target

out vec3 nextPosition;
out vec3 nextVelocity;
${TRANSITION}

vec3 rotate(vec3 p, float yaw, float pitch) {
  float c = cos(yaw), s = sin(yaw);
  p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
  c = cos(pitch);
  s = sin(pitch);
  return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
}

vec3 place(vec3 p, vec4 motion, float waves) {
  if (motion != vec4(0.0))
    p = rotate(p, time * motion.z + tilt.x * motion.x, motion.w - tilt.y * motion.y);
  if (waves > 0.5)
    p.y += 0.2 * sin(p.x * 1.7 + time * 1.1) + 0.15 * sin(p.z * 1.9 - time * 1.4)
         + 0.05 * sin((p.x + p.z) * 5.0 + time * 2.0);
  return p;
}

void main() {
  float t = transition(seed, progress);
  vec3 target = mix(place(pointA.xyz, motionA, wavesOn.x), place(pointB.xyz, motionB, wavesOn.y), t);

  if (instant > 0.5) {
    nextPosition = target;
    nextVelocity = vec3(0.0);
    return;
  }

  // Each pixel travels along its own arc, widest halfway
  float arc = sin(t * 3.14159);
  float angle = seed * 40.0 + time;
  target += arc * vec3(cos(angle) * 0.22, sin(angle * 1.3) * 0.22 + 0.12, 0.7 * sin(seed * 91.0) * 0.6);

  vec3 force = (target - position) * 70.0;
  float perspective = cameraDistance / (cameraDistance - position.z);

  vec2 away = position.xy * perspective - pointer.xy;
  float distance = length(away) + 1e-4;
  float reach = exp(-distance * distance * 22.0) * pointerOn;
  force.xy += away / distance * reach * 26.0 + pointer.zw * reach * 20.0;
  force.z += reach * 22.0;

  for (int i = 0; i < 4; i++) {
    float age = pulses[i].z;
    if (age < 0.0 || age > 1.6) continue;
    vec2 outward = position.xy * perspective - pulses[i].xy;
    float radius = length(outward) + 1e-4;
    float ring = exp(-pow((radius - age * 1.7) * 9.0, 2.0)) * (1.0 - age / 1.6);
    force.xy += outward / radius * ring * 55.0;
    force.z += ring * 60.0;
  }

  nextVelocity = (velocity + force * dt) * exp(-9.5 * dt);
  nextPosition = position + nextVelocity * dt;
}`;

/** Transform feedback needs a fragment shader, even though nothing is rasterized. */
export const SIMULATE_FRAGMENT = `#version 300 es
precision lowp float;
out vec4 color;
void main() { color = vec4(0.0); }`;
