/**
 * One point per cell. The state of two simulation steps is interpolated here, exactly like
 * the Canvas 2D drawing does in JavaScript.
 */
export const CELL_VERTEX = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in float x;
layout(location = 1) in float y;
layout(location = 2) in float size;
layout(location = 3) in float previousSize;
layout(location = 4) in float offsetX;
layout(location = 5) in float previousOffsetX;
layout(location = 6) in float offsetY;
layout(location = 7) in float previousOffsetY;
layout(location = 8) in float opacity;
layout(location = 9) in float previousOpacity;
layout(location = 10) in uint color;

uniform float alpha;
uniform float gap;
uniform float minSize;
uniform vec4 transform; // scale and translation, from grid units to canvas pixels
uniform vec3 view; // width, height and margin, in pixels
uniform highp sampler2D palette;

flat out vec4 box; // left, top, right, bottom, in canvas pixels
flat out vec4 fill;

void main() {
  float side = mix(previousSize, size, alpha);
  if (side <= minSize) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // behind the far plane: not drawn
    gl_PointSize = 1.0;
    return;
  }
  vec2 offset = vec2(mix(previousOffsetX, offsetX, alpha), mix(previousOffsetY, offsetY, alpha));
  vec2 corner = vec2(x, y) + offset + (gap - side) * 0.5;
  box = vec4(corner, corner + side) * transform.xyxy + transform.zwzw;

  int number = int(color);
  vec4 rgba = texelFetch(palette, ivec2(number & 255, number >> 8), 0);
  float strength = rgba.a * clamp(mix(previousOpacity, opacity, alpha), 0.0, 1.0);
  fill = vec4(rgba.rgb * strength, strength);

  // Whole pixels, so that the fragments at the edges exist and can be partly covered
  vec2 first = floor(box.xy);
  vec2 last = ceil(box.zw);
  float points = max(last.x - first.x, last.y - first.y);
  vec2 center = (first + points * 0.5 + view.z) / (view.xy + 2.0 * view.z);
  gl_PointSize = points;
  gl_Position = vec4(center.x * 2.0 - 1.0, 1.0 - center.y * 2.0, 0.0, 1.0);
}`;

/**
 * Covers each pixel by the exact area of the cell inside it, like fillRect drawn on the CPU.
 * Chrome's fillRect on the graphics card overestimates corners; the exact area also keeps the
 * brightness of a small cell constant while it moves between pixels.
 */
export const CELL_FRAGMENT = `#version 300 es
precision highp float;

uniform float top; // of the canvas, in framebuffer pixels
flat in vec4 box;
flat in vec4 fill;
out vec4 pixel;

void main() {
  vec2 center = vec2(gl_FragCoord.x, top - gl_FragCoord.y);
  vec2 covered = clamp(min(center + 0.5, box.zw) - max(center - 0.5, box.xy), 0.0, 1.0);
  pixel = fill * covered.x * covered.y;
}`;
