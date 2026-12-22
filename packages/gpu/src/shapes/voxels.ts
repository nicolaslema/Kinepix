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
  return shapeFromFunction((builder, context) => {
    const resolution = Math.max(26, Math.min(84, Math.round(Math.sqrt((context.count * 0.62) / 6.2))));
    const step = 2.1 / resolution / 1.25;
    const fit = voxelFit(context.aspect);
    const half = Math.ceil(0.95 / step);

    for (let i = -half; i <= half; i++) {
      for (let j = -half; j <= half; j++) {
        for (let k = -half; k <= half; k++) {
          const x = i * step;
          const y = j * step;
          const z = k * step;
          const color = sample(x, y, z);
          if (!color) continue;
          const top = !sample(x, y + step, z);
          const bottom = !sample(x, y - step, z);
          const visible =
            top || bottom ||
            !sample(x + step, y, z) || !sample(x - step, y, z) ||
            !sample(x, y, z + step) || !sample(x, y, z - step);
          if (!visible) continue;
          const light = top ? 1.08 : bottom ? 0.55 : 0.86;
          builder.add(
            x * fit * scale,
            y * fit * scale + offsetY,
            z * fit * scale,
            step * fit * scale,
            [Math.min(255, color[0] * light), Math.min(255, color[1] * light), Math.min(255, color[2] * light)]
          );
        }
      }
    }
    builder.cut();
    rest?.(builder, context);
  }, options.motion ?? { tilt: [0.6, 0.25], spin: 0.45, pitch: 0.28 });
}
