import type { Rgb, Shape, ShapeContext, ShapeMotion } from "../types";
import type { ShapeBuilder } from "./pack";
import { shapeFromFunction } from "./fromFunction";

export interface VoxelShapeOptions {
  /** Color of the solid at a point, or `null` where it is empty. Sampled from -0.95 to 0.95. */
  sample: (x: number, y: number, z: number) => Rgb | null;
  /** Default `0.78`. */
  scale?: number;
  /** Vertical position of the center. Default `0`. */
  offsetY?: number;
  /** Places the pixels the solid does not use. */
  rest?: (builder: ShapeBuilder, context: ShapeContext) => void;
  motion?: ShapeMotion;
}

/** How much a voxel shape shrinks to fit narrow canvases. */
export function voxelFit(aspect: number): number {
  return Math.min(1, aspect * 1.05);
}

/** Solid defined by a function. Only the voxels on its surface are generated. */
export function voxelShape(options: VoxelShapeOptions): Shape {
  const { sample, scale = 0.78, offsetY = 0, rest } = options;
  return shapeFromFunction(function* (builder, context) {
    const resolution = Math.max(26, Math.min(84, Math.round(Math.sqrt((context.count * 0.62) / 6.2))));
    const step = 2.1 / resolution / 1.25;
    const fit = voxelFit(context.aspect);
    const half = Math.ceil(0.95 / step);

    // One sample per cell, with an empty border so that neighbors can always be read
    const side = 2 * half + 3;
    const cells = new Array<Rgb | null>(side ** 3).fill(null);
    const indexOf = (i: number, j: number, k: number): number =>
      ((i + half + 1) * side + j + half + 1) * side + k + half + 1;
    for (let i = -half; i <= half; i++) {
      for (let j = -half; j <= half; j++) {
        for (let k = -half; k <= half; k++) cells[indexOf(i, j, k)] = sample(i * step, j * step, k * step);
      }
      if (i % 8 === 0) yield;
    }

    for (let i = -half; i <= half; i++) {
      for (let j = -half; j <= half; j++) {
        for (let k = -half; k <= half; k++) {
          const index = indexOf(i, j, k);
          const color = cells[index];
          if (!color) continue;
          const top = !cells[index + side];
          const bottom = !cells[index - side];
          const visible =
            top || bottom ||
            !cells[index + side * side] || !cells[index - side * side] ||
            !cells[index + 1] || !cells[index - 1];
          if (!visible) continue;
          const light = top ? 1.08 : bottom ? 0.55 : 0.86;
          builder.add(
            i * step * fit * scale,
            j * step * fit * scale + offsetY,
            k * step * fit * scale,
            step * fit * scale,
            [Math.min(255, color[0] * light), Math.min(255, color[1] * light), Math.min(255, color[2] * light)]
          );
        }
      }
      if (i % 16 === 0) yield;
    }
    builder.cut();
    rest?.(builder, context);
  }, options.motion ?? { tilt: [0.6, 0.25], spin: 0.45, pitch: 0.28 });
}
