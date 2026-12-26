import type { PixelGridProjection } from "../drawer";
import type { ResolvedDepthOptions } from "../types";

interface Pointer {
  x: number;
  y: number;
  inside: boolean;
}

/** Time in which the tilt covers most of the way to where it is going. */
const FOLLOW_MS = 180;
const RADIANS = Math.PI / 180;
/** Below this angle, about a hundredth of a pixel, the tilt has arrived. */
const ARRIVED = 1e-5;
/** Pixels that travel rise up to this many times the relief of a full cell. */
export const LIFT = 4;

/**
 * Point of the canvas where something at `x`, `y` and height `z` over the grid is seen. Writes
 * x, y, the scale, and how much light it gets. The WebGL2 shader of `@kinepix/gpu` has the same formula.
 */
export function project(view: PixelGridProjection, x: number, y: number, z: number, out: Float64Array): void {
  const px = x - view.centerX;
  const py = y - view.centerY;
  const turnedX = px * view.cosY + z * view.sinY;
  const turnedZ = z * view.cosY - px * view.sinY;
  const turnedY = py * view.cosX - turnedZ * view.sinX;
  const height = py * view.sinX + turnedZ * view.cosX;
  const scale = view.distance / Math.max(view.distance * 0.1, view.distance - height);
  out[0] = view.screenX + turnedX * scale;
  out[1] = view.screenY + turnedY * scale;
  out[2] = scale;
  out[3] = 1 - view.shade * Math.max(0, Math.min(1, 0.5 - height / (2 * view.range)));
}

/**
 * Tilt of the grid: it looks at the pointer, or sways slowly without one. `width` and `height`
 * are the ones of the canvas; the grid has a margin around it, see `getMargin`.
 */
export class GridTilt {
  private time = 0;
  private readonly now: [number, number] = [0, 0];
  private readonly previous: [number, number] = [0, 0];
  private margin: readonly [number, number] = [0, 0];

  constructor(private options: ResolvedDepthOptions, private width: number, private height: number) {}

  setOptions(options: ResolvedDepthOptions, width: number, height: number): void {
    this.options = options;
    this.width = width;
    this.height = height;
  }

  /**
   * Extra space that the grid needs on each side of the canvas to cover it with any tilt, in
   * whole cells so that those of the canvas stay where they were.
   */
  setGap(gap: number): readonly [number, number] {
    const { enabled, tilt, sway } = this.options;
    let [x, y] = [0, 0];
    if (enabled) {
      this.margin = [0, 0];
      const angle = Math.max(tilt, sway) * RADIANS;
      for (let turn = 0; turn <= 6; turn++) {
        const direction = (turn / 6) * (Math.PI / 2);
        const view = this.createProjection(angle * Math.sin(direction), angle * Math.cos(direction));
        // The other directions are mirror images of these
        for (const [cornerX, cornerY] of [[0, 0], [this.width, 0], [0, this.height], [this.width, this.height]]) {
          const [gridX, gridY] = unproject(view, cornerX, cornerY);
          x = Math.max(x, Math.abs(gridX - this.width / 2) - this.width / 2);
          y = Math.max(y, Math.abs(gridY - this.height / 2) - this.height / 2);
        }
      }
    }
    // A margin as large as the canvas is already nine times the cells
    this.margin = [Math.ceil(Math.min(x, this.width) / gap) * gap, Math.ceil(Math.min(y, this.height) / gap) * gap];
    return this.margin;
  }

  update(delta: number, pointer: Pointer): void {
    const { enabled, tilt, sway } = this.options;
    this.previous[0] = this.now[0];
    this.previous[1] = this.now[1];
    let [x, y] = [0, 0];
    if (enabled) {
      this.time += delta;
      if (pointer.inside && tilt > 0) {
        const right = (pointer.x / this.width) * 2 - 1;
        const down = (pointer.y / this.height) * 2 - 1;
        // The corners tilt as much as the sides, in both directions at once
        const strength = tilt / Math.max(1, Math.hypot(right, down));
        x = -strength * down;
        y = strength * right;
      } else {
        const strength = sway * Math.SQRT1_2;
        x = strength * Math.sin(this.time * 0.0008);
        y = strength * Math.sin(this.time * 0.0005 + 1);
      }
    }
    const step = 1 - Math.exp(-delta / FOLLOW_MS);
    this.now[0] = approach(this.now[0], x * RADIANS, step);
    this.now[1] = approach(this.now[1], y * RADIANS, step);
  }

  isMoving(): boolean {
    return this.now[0] !== this.previous[0] || this.now[1] !== this.previous[1];
  }

  /** What the drawers need, between the previous step and the current one. Null without depth. */
  getProjection(alpha = 1): PixelGridProjection | null {
    if (!this.options.enabled) return null;
    return this.createProjection(
      this.previous[0] + (this.now[0] - this.previous[0]) * alpha,
      this.previous[1] + (this.now[1] - this.previous[1]) * alpha
    );
  }

  private createProjection(angleX: number, angleY: number): PixelGridProjection {
    const { width, height, margin } = this;
    const { relief, perspective, shade, tilt, sway } = this.options;
    const steepest = Math.sin(Math.max(tilt, sway) * RADIANS);
    return {
      centerX: width / 2 + margin[0],
      centerY: height / 2 + margin[1],
      screenX: width / 2,
      screenY: height / 2,
      sinX: Math.sin(angleX),
      cosX: Math.cos(angleX),
      sinY: Math.sin(angleY),
      cosY: Math.cos(angleY),
      distance: perspective * Math.max(width, height),
      relief,
      shade,
      range: Math.max(1, relief + (steepest * (width + height)) / 2)
    };
  }

  /** Point of the grid that is seen at a point of the canvas. */
  toGrid(x: number, y: number): [number, number] {
    const view = this.getProjection();
    return view ? unproject(view, x, y) : [x, y];
  }
}

function approach(value: number, target: number, step: number): number {
  return Math.abs(target - value) < ARRIVED ? target : value + (target - value) * step;
}

/** `project` with a height of 0, solved for x and y. */
function unproject(view: PixelGridProjection, x: number, y: number): [number, number] {
  const { sinX, cosX, sinY, cosY, distance, centerX, centerY } = view;
  const u = x - view.screenX;
  const v = y - view.screenY;
  const a = distance * cosY - u * sinY * cosX;
  const b = u * sinX;
  const c = distance * sinY * sinX - v * sinY * cosX;
  const d = distance * cosX + v * sinX;
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-6) return [centerX + u, centerY + v];
  return [centerX + (distance * (u * d - v * b)) / determinant, centerY + (distance * (v * a - u * c)) / determinant];
}
