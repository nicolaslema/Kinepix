import { PixelCellBuffer } from "../cell-buffer";
import { ResolvedPaletteCycleEffectOptions } from "../../types";
import { PixelGridPostEffect } from "./types";

export class PaletteCycleEffect implements PixelGridPostEffect {
  readonly id = "palette-cycle";
  // Runs last: its activeOnly scope gate reads targetSize, which by this point reflects
  // both PixelDissolveEffect's (order 10) and ShockwaveBurstEffect's (order 20) mutations --
  // e.g. a cell revealed by a passing shockwave becomes eligible for palette-cycling in the
  // same frame. Was an accidental tie with ShockwaveBurstEffect (both order 20, broken only
  // by push order + Array.sort's stability) until this was made explicit.
  readonly order = 30;

  private phase = 0;
  private appliedShift = -1;
  private baseIndices: Uint32Array = new Uint32Array(0);
  private readonly paletteIndexByColor = new Map<number, number>();
  private palette: Uint32Array = new Uint32Array(0);

  constructor(
    private readonly options: ResolvedPaletteCycleEffectOptions,
    buffer: PixelCellBuffer
  ) {
    this.configure(buffer);
  }

  configure(buffer: PixelCellBuffer): void {
    this.palette = buffer.colors.addAll(this.options.palette);
    this.paletteIndexByColor.clear();
    this.palette.forEach((color, i) => {
      if (!this.paletteIndexByColor.has(color)) this.paletteIndexByColor.set(color, i);
    });
    this.baseIndices = this.createBaseIndices(buffer);
  }

  resize(buffer: PixelCellBuffer, map: Int32Array): void {
    const previous = this.baseIndices;
    this.baseIndices = this.createBaseIndices(buffer);
    for (let i = 0; i < buffer.count; i++) {
      if (map[i] >= 0) this.baseIndices[i] = previous[map[i]];
    }
  }

  private createBaseIndices(buffer: PixelCellBuffer): Uint32Array {
    return Uint32Array.from({ length: buffer.count }, (_, i) => this.getBaseIndex(buffer, i));
  }

  private getBaseIndex(buffer: PixelCellBuffer, index: number): number {
    return this.paletteIndexByColor.get(buffer.baseColor[index]) ?? (index % Math.max(1, this.palette.length));
  }

  onLand(buffer: PixelCellBuffer, index: number): void {
    this.baseIndices[index] = this.getBaseIndex(buffer, index);
  }

  applyToTravelers(travelers: PixelCellBuffer): void {
    if (this.palette.length < 2) return;
    const shift = this.getShift();
    for (let k = 0; k < travelers.count; k++) {
      travelers.color[k] = this.palette[(this.getBaseIndex(travelers, k) + shift) % this.palette.length];
    }
  }

  update(delta: number): void {
    this.phase += delta * 0.001 * this.options.speed;
  }

  private getShift(): number {
    return Math.floor(this.phase * this.palette.length) % this.palette.length;
  }

  isIdle(): boolean {
    return this.palette.length < 2 || this.getShift() === this.appliedShift;
  }

  apply(buffer: PixelCellBuffer): void {
    if (this.palette.length < 2) return;

    const threshold = this.options.activationThreshold;
    const shift = this.getShift();
    this.appliedShift = shift;
    for (let i = 0; i < buffer.count; i++) {
      if (this.options.scope === "activeOnly" && buffer.targetSize[i] <= threshold) {
        continue;
      }

      const colorIndex = (this.baseIndices[i] + shift) % this.palette.length;
      buffer.color[i] = this.palette[colorIndex];
    }
  }
}
