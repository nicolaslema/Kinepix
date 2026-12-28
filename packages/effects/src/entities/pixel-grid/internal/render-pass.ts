import { IRenderer } from "@kinepix/core";
import { PixelGridProjection } from "../drawer";
import { PixelCellBuffer } from "./cell-buffer";
import { project } from "./projection";

const point = new Float64Array(4);

export interface PixelRenderViewport {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function renderPixelCells(
  renderer: IRenderer,
  buffer: PixelCellBuffer,
  minRenderableSize = 0.5,
  viewport?: PixelRenderViewport,
  alpha = 1,
  projection: PixelGridProjection | null = null
): void {
  const ctx = renderer.getContext();
  const renderAlpha = Math.max(0, Math.min(1, alpha));
  const gap = buffer.gap;
  const { lift: lifts, previousLift: previousLifts } = buffer;
  let currentColor = -1;
  let currentOpacity = -1;

  for (let i = 0; i < buffer.count; i++) {
    const previousSize = buffer.previousSize[i];
    const size = previousSize + (buffer.size[i] - previousSize) * renderAlpha;
    if (size <= minRenderableSize) continue;

    const previousOffsetX = buffer.previousOffsetX[i];
    const offsetX = previousOffsetX + (buffer.offsetX[i] - previousOffsetX) * renderAlpha;
    const previousOffsetY = buffer.previousOffsetY[i];
    const offsetY = previousOffsetY + (buffer.offsetY[i] - previousOffsetY) * renderAlpha;
    const previousOpacity = buffer.previousOpacity[i];
    let opacity = previousOpacity + (buffer.opacity[i] - previousOpacity) * renderAlpha;

    const offset = (gap - size) * 0.5;
    let drawX = buffer.x[i] + offsetX + offset;
    let drawY = buffer.y[i] + offsetY + offset;
    let drawSize = size;
    if (projection) {
      const previousLift = previousLifts ? previousLifts[i] : 0;
      const lift = lifts ? previousLift + (lifts[i] - previousLift) * renderAlpha : 0;
      project(projection, drawX + size * 0.5, drawY + size * 0.5, projection.relief * (size / gap + lift), point);
      drawSize = size * point[2];
      opacity *= point[3];
      drawX = point[0] - drawSize * 0.5;
      drawY = point[1] - drawSize * 0.5;
    }

    if (viewport) {
      const drawMaxX = drawX + drawSize;
      const drawMaxY = drawY + drawSize;
      if (
        drawMaxX < viewport.minX ||
        drawX > viewport.maxX ||
        drawMaxY < viewport.minY ||
        drawY > viewport.maxY
      ) {
        continue;
      }
    }

    const color = buffer.color[i];
    if (color !== currentColor) {
      currentColor = color;
      ctx.fillStyle = buffer.colors.css[color];
    }

    if (opacity !== currentOpacity) {
      currentOpacity = opacity;
      ctx.globalAlpha = currentOpacity;
    }
    if (drawSize <= 0) continue;

    ctx.fillRect(
      drawX,
      drawY,
      drawSize,
      drawSize
    );
  }

  if (currentOpacity !== 1) {
    ctx.globalAlpha = 1;
  }
}
