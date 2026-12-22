import type { Rgb, Shape, ShapeContext, ShapeMotion } from "../types";
import type { ShapeBuilder } from "./pack";
import { shapeFromFunction } from "./fromFunction";

export interface TextShapeOptions {
  lines: readonly string[];
  /** CSS font family. Web fonts are loaded before the text is built. */
  fontFamily: string;
  /** Default `700`. */
  fontWeight?: number | string;
  colors: {
    edge: Rgb;
    /** Upper and lower half of each line. */
    top: Rgb;
    bottom: Rgb;
    /** Near and far half of the extrusion. */
    side: Rgb;
    sideFar: Rgb;
  };
  /** Thickness, relative to the width of the text. Default `0.07`. */
  depth?: number;
  /** Vertical position of the center. Default `0`. */
  offsetY?: number;
  /** Places the pixels the text does not use. */
  rest?: (builder: ShapeBuilder, context: ShapeContext) => void;
  motion?: ShapeMotion;
}

/** Extruded text made of voxels. Only visible voxels are generated. */
export function textShape(options: TextShapeOptions): Shape {
  const { lines, fontFamily, fontWeight = 700, colors, depth: thickness = 0.07, offsetY = 0, rest } = options;
  if (lines.length === 0) throw new Error("textShape needs at least one line.");
  const font = (size: number): string => `${fontWeight} ${size}px ${fontFamily}`;

  const shape = shapeFromFunction(function* (builder, context) {
    const columns = Math.round(Math.sqrt(context.count) * 0.62);
    const rows = Math.ceil(columns * 0.31 * lines.length);
    const isFilled = rasterize(lines, font, columns, rows);
    // As wide as the canvas allows, unless the lines would not fit in its height
    const pixel = Math.min(context.aspect * 1.62, 2.05, (1.9 * columns) / rows) / columns;
    const depth = Math.max(5, Math.round(columns * thickness));

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        if (!isFilled(i, j)) continue;
        const inside =
          isFilled(i - 1, j) && isFilled(i + 1, j) && isFilled(i, j - 1) && isFilled(i, j + 1);
        const face = inside ? (((j / rows) * lines.length) % 1 < 0.5 ? colors.top : colors.bottom) : colors.edge;
        for (let z = 0; z < depth; z++) {
          if (z > 0 && inside && z < depth - 1) continue;
          builder.add(
            (i - columns / 2) * pixel,
            -(j - rows / 2) * pixel + offsetY,
            (depth / 2 - z) * pixel,
            pixel * (z > 0 ? 1.02 : 0.9),
            z === 0 ? face : z < depth * 0.5 ? colors.side : colors.sideFar
          );
        }
      }
      if (j % 16 === 15) yield;
    }
    builder.cut();
    rest?.(builder, context);
  }, options.motion ?? { tilt: [0.5, 0.35] });

  return {
    ...shape,
    load() {
      const text = lines.join("");
      if (document.fonts.check(font(80), text)) return undefined;
      // If the font cannot be loaded, the browser draws the next family in the list
      return document.fonts.load(font(80), text).then(() => {}, () => {});
    }
  };
}

/** Narrowest a line can get before its height shrinks too. */
const MIN_SQUEEZE = 0.7;

function rasterize(
  lines: readonly string[],
  font: (size: number) => string,
  columns: number,
  rows: number
): (i: number, j: number) => boolean {
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("textShape needs a 2D canvas context to draw the text.");
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font(((rows * 0.94) / lines.length) * 1.2);
  lines.forEach((line, i) => {
    const fit = Math.min(1, (columns * 0.98) / ctx.measureText(line).width);
    ctx.save();
    ctx.translate(columns / 2, rows * (0.5 + ((i - (lines.length - 1) / 2) * 0.96) / lines.length));
    ctx.scale(fit, Math.min(1, fit / MIN_SQUEEZE)); // past the limit, long lines also get shorter
    ctx.fillText(line, 0, 0);
    ctx.restore();
  });
  const { data } = ctx.getImageData(0, 0, columns, rows);
  return (i, j) =>
    i >= 0 && j >= 0 && i < columns && j < rows && data[(j * columns + i) * 4 + 3] > 128;
}
