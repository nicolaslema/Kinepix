import {
  fade,
  getPermutationTable,
  grad,
  hash2D,
  lerp,
  clamp,
  TURBULENCE_OCTAVES
} from "../utils/math";
import type { OrganicNoisePattern } from "./OrganicNoiseInfluence";

// Base spatial frequencies at scale=1, chosen so every pattern reads as comparably grained
// at the default radius=150 (same order of magnitude as the 0.03/0.04/0.02 of "waves").
export const PERLIN_BASE_FREQUENCY = 0.015;
export const CELLS_BASE_FREQUENCY = 0.02;
export const TURBULENCE_BASE_FREQUENCY = 0.015;

export interface NoiseSettings {
  pattern: OrganicNoisePattern;
  time: number;
  scale: number;
  seed: number;
}

/** Points of a 256 x 256 window of the lattice; larger windows only lose cache hits. */
const LATTICE_SIZE = 256;
const LATTICE_MASK = LATTICE_SIZE - 1;

/**
 * Feature points of cellular noise, remembered by lattice cell. They only depend on the cell
 * and the seed, and the visible window moves slowly, so almost every read is a hit.
 */
class FeaturePoints {
  readonly x = new Float64Array(LATTICE_SIZE * LATTICE_SIZE);
  readonly y = new Float64Array(LATTICE_SIZE * LATTICE_SIZE);
  private readonly cellX = new Float64Array(LATTICE_SIZE * LATTICE_SIZE).fill(NaN);
  private readonly cellY = new Float64Array(LATTICE_SIZE * LATTICE_SIZE);

  constructor(readonly seed: number) {}

  /** Returns the slot that holds the feature point of a lattice cell. */
  slot(ix: number, iy: number): number {
    const slot = (ix & LATTICE_MASK) * LATTICE_SIZE + (iy & LATTICE_MASK);
    if (this.cellX[slot] !== ix || this.cellY[slot] !== iy) {
      this.cellX[slot] = ix;
      this.cellY[slot] = iy;
      this.x[slot] = ix + hash2D(ix, iy, 0, this.seed);
      this.y[slot] = iy + hash2D(ix, iy, 91.7, this.seed);
    }
    return slot;
  }
}

/**
 * Evaluates noise one grid column at a time. Results are identical to calling the functions
 * of `utils/math` per cell: only the terms that depend on a single axis are computed once.
 */
export class NoiseColumns {
  private points: FeaturePoints | null = null;

  // Per-row terms, valid for one frame. Perlin-based patterns keep one block per octave.
  private rowsKey: { ys: Float32Array; time: number; scale: number; pattern: string } | null = null;
  private rowA = new Float64Array(0);
  private rowB = new Float64Array(0);
  private rowCell = new Int32Array(0);
  private diagonal = new Float64Array(0);
  private readonly px = new Float64Array(9);
  private readonly py = new Float64Array(9);

  /** Writes the noise of rows `from..to` into `out`. `ys` holds the y of every grid row. */
  fill(
    settings: NoiseSettings,
    x: number,
    column: number,
    columns: number,
    ys: Float32Array,
    from: number,
    to: number,
    out: Float64Array
  ): void {
    switch (settings.pattern) {
      case "perlin":
        this.fillPerlin(settings, x, ys, from, to, out, PERLIN_BASE_FREQUENCY, 1);
        break;
      case "turbulence":
        this.fillPerlin(settings, x, ys, from, to, out, TURBULENCE_BASE_FREQUENCY, TURBULENCE_OCTAVES);
        break;
      case "cells":
        this.fillCells(settings, x, ys, from, to, out);
        break;
      default:
        this.fillWaves(settings, x, column, columns, ys, from, to, out);
    }
  }

  /** True when the per-row terms must be computed again. */
  private startRows(settings: NoiseSettings, ys: Float32Array, blocks: number): boolean {
    const key = this.rowsKey;
    if (
      key && key.ys === ys && key.time === settings.time &&
      key.scale === settings.scale && key.pattern === settings.pattern
    ) {
      return false;
    }
    this.rowsKey = { ys, time: settings.time, scale: settings.scale, pattern: settings.pattern };
    const length = ys.length * blocks;
    if (this.rowA.length < length) {
      this.rowA = new Float64Array(length);
      this.rowB = new Float64Array(length);
      this.rowCell = new Int32Array(length);
    }
    return true;
  }

  private fillWaves(
    { time, scale }: NoiseSettings,
    x: number,
    column: number,
    columns: number,
    ys: Float32Array,
    from: number,
    to: number,
    out: Float64Array
  ): void {
    const rows = ys.length;
    const gap = rows > 1 ? ys[1] : 0;
    // The third wave depends on x + y. When positions are exact multiples of the gap, that
    // sum is the same along each diagonal; with other gaps rounding differs, so skip it.
    const exactDiagonals = gap > 0 && Number.isInteger(gap * 256) && x === column * gap;

    if (this.startRows({ pattern: "waves", time, scale, seed: 0 }, ys, 1)) {
      for (let row = 0; row < rows; row++) {
        this.rowA[row] = Math.cos(ys[row] * 0.04 * scale - time * 0.7);
      }
      if (exactDiagonals) {
        const count = columns + rows;
        if (this.diagonal.length < count) this.diagonal = new Float64Array(count);
        for (let i = 0; i < count; i++) {
          this.diagonal[i] = Math.sin(i * gap * 0.02 * scale + time * 0.5);
        }
      }
    }

    const waveX = Math.sin(x * 0.03 * scale + time);
    const { rowA, diagonal } = this;
    for (let row = from; row <= to; row++) {
      const third = exactDiagonals
        ? diagonal[column + row]
        : Math.sin((x + ys[row]) * 0.02 * scale + time * 0.5);
      out[row] = 0.5 + 0.5 * ((waveX * rowA[row] + third) / 2);
    }
  }

  private fillPerlin(
    settings: NoiseSettings,
    x: number,
    ys: Float32Array,
    from: number,
    to: number,
    out: Float64Array,
    baseFrequency: number,
    octaves: number
  ): void {
    const { time, scale } = settings;
    const rows = ys.length;
    const table = getPermutationTable(settings.seed);

    if (this.startRows(settings, ys, octaves)) {
      for (let octave = 0, frequency = 1; octave < octaves; octave++, frequency *= 2) {
        for (let row = 0; row < rows; row++) {
          const y = (ys[row] * baseFrequency * scale + time * 0.7) * frequency;
          const floored = Math.floor(y);
          const index = octave * rows + row;
          this.rowCell[index] = floored & 255;
          this.rowA[index] = y - floored;
          this.rowB[index] = fade(y - floored);
        }
      }
    }

    const { rowA, rowB, rowCell } = this;
    const baseX = x * baseFrequency * scale + time;
    let amplitude = octaves === 1 ? 1 : 0.5;
    let amplitudeSum = 0;
    for (let octave = 0, frequency = 1; octave < octaves; octave++, frequency *= 2) {
      const octaveX = baseX * frequency;
      const floored = Math.floor(octaveX);
      const cell = floored & 255;
      const xf = octaveX - floored;
      const u = fade(xf);
      const left = table[cell];
      const right = table[cell + 1];
      const offset = octave * rows;

      for (let row = from; row <= to; row++) {
        const index = offset + row;
        const yf = rowA[index];
        const a = left + rowCell[index];
        const b = right + rowCell[index];
        const value = lerp(
          rowB[index],
          lerp(u, grad(table[table[a]], xf, yf), grad(table[table[b]], xf - 1, yf)),
          lerp(u, grad(table[table[a + 1]], xf, yf - 1), grad(table[table[b + 1]], xf - 1, yf - 1))
        );
        out[row] = octave === 0 ? amplitude * value : out[row] + amplitude * value;
      }
      amplitudeSum += amplitude;
      amplitude *= 0.5;
    }

    for (let row = from; row <= to; row++) {
      out[row] = 0.5 + 0.5 * clamp(out[row] / amplitudeSum, -1, 1);
    }
  }

  private fillCells(
    { time, scale, seed }: NoiseSettings,
    x: number,
    ys: Float32Array,
    from: number,
    to: number,
    out: Float64Array
  ): void {
    if (this.points?.seed !== seed) this.points = new FeaturePoints(seed);
    const points = this.points;
    const { px, py } = this;
    const noiseX = x * CELLS_BASE_FREQUENCY * scale + time;
    const ix = Math.floor(noiseX);
    let loadedRow = NaN;

    for (let row = from; row <= to; row++) {
      const noiseY = ys[row] * CELLS_BASE_FREQUENCY * scale + time * 0.7;
      const iy = Math.floor(noiseY);
      if (iy !== loadedRow) {
        loadedRow = iy;
        for (let i = 0; i < 9; i++) {
          const slot = points.slot(ix + (i % 3) - 1, iy + Math.floor(i / 3) - 1);
          const dx = points.x[slot] - noiseX;
          px[i] = dx * dx;
          py[i] = points.y[slot];
        }
      }

      let nearest = Infinity;
      for (let i = 0; i < 9; i++) {
        const dy = py[i] - noiseY;
        const distance = px[i] + dy * dy;
        if (distance < nearest) nearest = distance;
      }
      out[row] = clamp(Math.sqrt(nearest) / Math.SQRT2, 0, 1);
    }
  }
}
