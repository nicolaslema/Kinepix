import type { Shape, ShapeContext, ShapeMotion } from "../types";
import type { ShapeBuilder } from "./pack";
import { shapeFromFunction } from "./fromFunction";

export interface ImageShapeOptions {
  /** Images from another origin need CORS headers. */
  src: string;
  /** Share of the canvas the image can take, from 0 to 1. Default `0.8`. */
  scale?: number;
  /** Pixels at or below this opacity, from 0 to 1, are left out. Default `0.5`. */
  alphaThreshold?: number;
  /** Vertical position of the center. Default `0`. */
  offsetY?: number;
  /** Places the pixels the image does not use. */
  rest?: (builder: ShapeBuilder, context: ShapeContext) => void;
  motion?: ShapeMotion;
}

/** Flat image that keeps its own colors. Transparent areas are left empty. */
export function imageShape(options: ImageShapeOptions): Shape {
  const { src, scale = 0.8, alphaThreshold = 0.5, offsetY = 0, rest } = options;
  let image: HTMLImageElement | null = null;
  let loading: Promise<void> | undefined;

  const shape = shapeFromFunction((builder, context) => {
    if (!image) throw new Error(`Image "${src}" is not loaded yet.`);
    const ratio = image.naturalWidth / image.naturalHeight;
    const { columns, rows, data, visible } = sampleToFit(image, ratio, context.count, alphaThreshold * 255);
    const height = Math.min(2 * scale, (2 * context.aspect * scale) / ratio);
    const cell = height / rows;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const at = (j * columns + i) * 4;
        if (!visible(at)) continue;
        builder.add(
          (i + 0.5 - columns / 2) * cell,
          (rows / 2 - j - 0.5) * cell + offsetY,
          0,
          cell * 1.04,
          [data[at], data[at + 1], data[at + 2]]
        );
      }
    }
    rest?.(builder, context);
  }, options.motion ?? { tilt: [0.5, 0.35] });

  return {
    ...shape,
    load() {
      if (image) return undefined;
      loading ??= loadImage(src).then(
        (loaded) => { image = loaded; },
        (error) => {
          loading = undefined; // a later attempt can succeed
          throw error;
        }
      );
      return loading;
    }
  };
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Image "${src}" could not be loaded. Check the URL and its CORS headers.`));
    image.src = src;
  });
  if (!image.naturalWidth || !image.naturalHeight) throw new Error(`Image "${src}" has no size of its own.`);
  return image;
}

/** Highest resolution whose visible pixels fit in `count`. */
function sampleToFit(image: HTMLImageElement, ratio: number, count: number, minAlpha: number) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("imageShape needs a 2D canvas context to read the image.");
  ctx.imageSmoothingQuality = "high";
  const read = (cells: number) => {
    const rows = Math.max(1, Math.floor(Math.sqrt(cells / ratio)));
    const columns = Math.max(1, Math.min(Math.floor(cells / rows), Math.round(rows * ratio)));
    canvas.width = columns;
    canvas.height = rows;
    ctx.drawImage(image, 0, 0, columns, rows);
    const { data } = ctx.getImageData(0, 0, columns, rows);
    const visible = (at: number): boolean => data[at + 3] > minAlpha;
    let used = 0;
    for (let at = 0; at < data.length; at += 4) if (visible(at)) used++;
    return { columns, rows, data, visible, used };
  };

  let result = read(count);
  // Transparent areas leave pixels free: use them for detail, up to 8 times more cells
  if (result.used > 0 && result.used < count * 0.9) {
    let cells = Math.min(count * 8, (count * count * 0.97) / result.used);
    result = read(cells);
    while (result.used > count) result = read((cells *= 0.95));
  }
  return result;
}
