import { ColorTable } from "./color-table";

export interface PixelCellBuffer {
  readonly count: number;
  readonly gap: number;
  readonly maxSize: number;
  /** True when `x` and `y` change over time. In the grid they never do. */
  readonly moves?: boolean;

  readonly x: Float32Array;
  readonly y: Float32Array;

  readonly size: Float32Array;
  readonly previousSize: Float32Array;
  readonly targetSize: Float32Array;

  readonly offsetX: Float32Array;
  readonly previousOffsetX: Float32Array;
  readonly offsetY: Float32Array;
  readonly previousOffsetY: Float32Array;

  readonly opacity: Float32Array;
  readonly previousOpacity: Float32Array;

  /** Only in pixels that travel: extra height, in times the relief of a full cell. */
  readonly lift?: Float32Array;
  readonly previousLift?: Float32Array;

  readonly breathPhase: Float32Array;
  readonly breathOffset: Float32Array;

  /** Numbers of `colors`. */
  readonly color: Uint32Array;
  readonly baseColor: Uint32Array;
  readonly colors: ColorTable;
}

export function createCellBuffer(
  columns: number,
  rows: number,
  gap: number,
  colors: readonly string[],
  table = new ColorTable()
): PixelCellBuffer {
  const count = columns * rows;
  const palette = table.addAll(colors);
  const buffer: PixelCellBuffer = {
    count,
    gap,
    maxSize: gap,
    x: new Float32Array(count),
    y: new Float32Array(count),
    size: new Float32Array(count),
    previousSize: new Float32Array(count),
    targetSize: new Float32Array(count),
    offsetX: new Float32Array(count),
    previousOffsetX: new Float32Array(count),
    offsetY: new Float32Array(count),
    previousOffsetY: new Float32Array(count),
    opacity: new Float32Array(count).fill(1),
    previousOpacity: new Float32Array(count).fill(1),
    breathPhase: new Float32Array(count),
    breathOffset: new Float32Array(count),
    color: new Uint32Array(count),
    baseColor: new Uint32Array(count),
    colors: table
  };

  // Single fused loop, x-outer/y-inner, matching getCellIndex's `x * rows + y` mapping and
  // calling Math.random() exactly 3 times per cell (color, breathPhase, breathOffset) in
  // this order, cell-by-cell -- required for visual-baseline.test.ts's seeded-Math.random
  // snapshot to stay bit-identical, and for PaletteCycleEffect's index-aligned baseIndices.
  for (let x = 0; x < columns; x++) {
    for (let y = 0; y < rows; y++) {
      const i = x * rows + y;
      buffer.x[i] = x * gap;
      buffer.y[i] = y * gap;

      const color = palette[Math.floor(Math.random() * palette.length)];
      buffer.color[i] = color;
      buffer.baseColor[i] = color;

      buffer.breathPhase[i] = Math.random() * Math.PI * 2;
      buffer.breathOffset[i] = Math.random() * 0.5 + 0.5;
    }
  }

  return buffer;
}

export interface GridSize {
  columns: number;
  rows: number;
  gap: number;
  /** Space before the canvas, which cells keep their distance to. */
  margin?: readonly [number, number];
}

/**
 * Maps each index of the `next` grid to the cell of `previous` in the same position, or -1 if
 * there was none.
 */
export function createResizeMap(previous: GridSize, next: GridSize): Int32Array {
  const map = new Int32Array(next.columns * next.rows).fill(-1);
  const [nextX, nextY] = next.margin ?? [0, 0];
  const [previousX, previousY] = previous.margin ?? [0, 0];
  const find = (index: number, from: number, to: number): number =>
    Math.floor(((index + 0.5) * next.gap - from + to) / previous.gap);
  for (let x = 0; x < next.columns; x++) {
    const fromX = find(x, nextX, previousX);
    if (fromX < 0 || fromX >= previous.columns) continue;
    for (let y = 0; y < next.rows; y++) {
      const fromY = find(y, nextY, previousY);
      if (fromY < 0 || fromY >= previous.rows) continue;
      map[x * next.rows + y] = fromX * previous.rows + fromY;
    }
  }
  return map;
}

/**
 * Carries the state of surviving cells into a freshly created buffer. With another gap sizes
 * are scaled, and colors and breathing phases stay new: several cells may come from the same
 * one, and repeating them would draw blocks.
 */
export function copySurvivingCells(
  previous: PixelCellBuffer,
  next: PixelCellBuffer,
  map: Int32Array
): void {
  const scale = next.maxSize / previous.maxSize;
  for (let i = 0; i < next.count; i++) {
    const from = map[i];
    if (from < 0) continue;
    next.size[i] = previous.size[from] * scale;
    next.previousSize[i] = previous.previousSize[from] * scale;
    next.targetSize[i] = previous.targetSize[from] * scale;
    next.offsetX[i] = previous.offsetX[from];
    next.previousOffsetX[i] = previous.previousOffsetX[from];
    next.offsetY[i] = previous.offsetY[from];
    next.previousOffsetY[i] = previous.previousOffsetY[from];
    next.opacity[i] = previous.opacity[from];
    next.previousOpacity[i] = previous.previousOpacity[from];
    if (scale !== 1) continue;
    next.breathPhase[i] = previous.breathPhase[from];
    next.breathOffset[i] = previous.breathOffset[from];
    next.color[i] = previous.color[from];
    next.baseColor[i] = previous.baseColor[from];
  }
}

const MAX_KNOWN_COLORS = 1024;

/** Gives the cells a new palette. With the same length, each color takes the place of the old one. */
export function recolorCells(
  buffer: PixelCellBuffer,
  previous: readonly string[],
  next: readonly string[]
): void {
  const { baseColor, colors } = buffer;
  const oldNumbers = colors.addAll(previous);
  const place = new Map(Array.from(oldNumbers, (number, i) => [number, i]));
  const keepPlaces = previous.length === next.length && place.size === previous.length;
  const places = Array.from(baseColor, (number) =>
    (keepPlaces ? place.get(number) : undefined) ?? Math.floor(Math.random() * next.length)
  );

  // Colors that change all the time, like an animated prop, must not fill the table.
  const restart = colors.css.length > MAX_KNOWN_COLORS;
  if (restart) colors.clear();
  const numbers = colors.addAll(next);
  for (let i = 0; i < buffer.count; i++) baseColor[i] = numbers[places[i]];
  if (restart) buffer.color.set(baseColor);
}

export function getBreathFactor(
  buffer: PixelCellBuffer,
  index: number,
  time: number,
  breathSpeed: number
): number {
  const t = time * 0.001 * breathSpeed;
  return (
    (Math.sin(t + buffer.breathPhase[index]) * 0.5 + 0.5) *
    buffer.breathOffset[index]
  );
}

/** Starts a frame: keeps the current state as the previous one and clears the rest. */
export function resetCells(buffer: PixelCellBuffer): void {
  buffer.previousSize.set(buffer.size);
  buffer.previousOffsetX.set(buffer.offsetX);
  buffer.previousOffsetY.set(buffer.offsetY);
  buffer.previousOpacity.set(buffer.opacity);
  buffer.targetSize.fill(0);
  buffer.offsetX.fill(0);
  buffer.offsetY.fill(0);
  buffer.opacity.fill(1);
  buffer.color.set(buffer.baseColor);
}

/** True when the last frame left every cell exactly as it was. */
export function isSettled(buffer: PixelCellBuffer): boolean {
  const { size, previousSize, offsetX, previousOffsetX, offsetY, previousOffsetY, opacity, previousOpacity } = buffer;
  for (let i = 0; i < buffer.count; i++) {
    if (
      size[i] !== previousSize[i] || offsetX[i] !== previousOffsetX[i] ||
      offsetY[i] !== previousOffsetY[i] || opacity[i] !== previousOpacity[i]
    ) {
      return false;
    }
  }
  return true;
}

/** True when some cell has a size to reach. */
export function hasActiveCells(buffer: PixelCellBuffer): boolean {
  for (let i = 0; i < buffer.count; i++) {
    if (buffer.targetSize[i] > 0) return true;
  }
  return false;
}

export function getInterpolatedSize(
  buffer: PixelCellBuffer,
  index: number,
  alpha: number
): number {
  return (
    buffer.previousSize[index] +
    (buffer.size[index] - buffer.previousSize[index]) * alpha
  );
}

export function getInterpolatedOffsetX(
  buffer: PixelCellBuffer,
  index: number,
  alpha: number
): number {
  return (
    buffer.previousOffsetX[index] +
    (buffer.offsetX[index] - buffer.previousOffsetX[index]) * alpha
  );
}

export function getInterpolatedOffsetY(
  buffer: PixelCellBuffer,
  index: number,
  alpha: number
): number {
  return (
    buffer.previousOffsetY[index] +
    (buffer.offsetY[index] - buffer.previousOffsetY[index]) * alpha
  );
}

export function getInterpolatedOpacity(
  buffer: PixelCellBuffer,
  index: number,
  alpha: number
): number {
  return (
    buffer.previousOpacity[index] +
    (buffer.opacity[index] - buffer.previousOpacity[index]) * alpha
  );
}
