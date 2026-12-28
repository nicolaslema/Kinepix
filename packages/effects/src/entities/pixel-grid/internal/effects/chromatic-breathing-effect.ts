import { getBreathFactor, PixelCellBuffer } from "../cell-buffer";
import { ResolvedChromaticBreathingEffectOptions } from "../../types";
import { PixelGridPostEffect } from "./types";

export class ChromaticBreathingEffect implements PixelGridPostEffect {
  readonly id = "chromatic-breathing";
  // After paletteCycle (30): if both are enabled, this wins on `color` for the same cell in
  // the same frame (last-write-wins, documented in API.md).
  readonly order = 40;

  private elapsed = 0;
  private palette: Uint32Array;

  constructor(private readonly options: ResolvedChromaticBreathingEffectOptions, buffer: PixelCellBuffer) {
    this.palette = buffer.colors.addAll(options.palette);
  }

  configure(buffer: PixelCellBuffer): void {
    this.palette = buffer.colors.addAll(this.options.palette);
  }

  update(delta: number): void {
    this.elapsed += delta;
  }

  isIdle(hasActiveCells: boolean): boolean {
    return this.palette.length < 2 || (this.options.scope === "activeOnly" && !hasActiveCells);
  }

  applyToTravelers(travelers: PixelCellBuffer): void {
    this.apply(travelers);
  }

  apply(buffer: PixelCellBuffer): void {
    if (this.palette.length < 2) return;

    const { speed, scope, activationThreshold } = this.options;

    for (let i = 0; i < buffer.count; i++) {
      if (scope === "activeOnly" && buffer.targetSize[i] <= activationThreshold) continue;

      const wave = getBreathFactor(buffer, i, this.elapsed, speed);
      const index = Math.min(this.palette.length - 1, Math.floor(wave * this.palette.length));
      buffer.color[i] = this.palette[index];
    }
  }
}
