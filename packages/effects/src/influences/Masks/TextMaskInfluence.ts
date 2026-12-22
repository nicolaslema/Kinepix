import { boxBlur } from "../../utils/box-blur";
import { MaskArea, MaskInfluence } from "./MaskInfluence";

export type TextRevealMode = "instant" | "typewriter";

export interface TextMaskRevealOptions {
  /** `"typewriter"` writes the text letter by letter. Default `"instant"`. */
  mode?: TextRevealMode;
  /** Default `12`. */
  charsPerSecond?: number;
  /** Starts again after a pause. Default `false`. */
  loop?: boolean;
  /** Default `0`. */
  startDelayMs?: number;
}

export interface TextMaskOptions {
  font: string;
  strength?: number;
  blurRadius?: number;
  reveal?: TextMaskRevealOptions;
  /** Share of `area` the text may take, from 0 to 1. Replaces the size of the font, which must be in px. */
  fit?: number;
  area?: MaskArea;
  /** Fired when the mask is drawn again because its web font finished loading. */
  onRegenerate?: () => void;
}

export class TextMaskInfluence extends MaskInfluence {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private text: string;
  private font: string;
  private blurRadius: number;
  private revealMode: TextRevealMode = "instant";
  private charsPerSecond = 12;
  private revealLoop = false;
  private startDelayMs = 0;
  private elapsed = 0;
  private revealedChars: number;
  private disposed = false;
  private onRegenerate?: () => void;
  private fit?: number;
  private area?: MaskArea;

  constructor(
    text: string,
    centerX: number,
    centerY: number,
    options: TextMaskOptions
  ) {
    super(centerX, centerY, options.strength ?? 1);

    this.text = text;
    this.font = options.font;
    this.blurRadius = options.blurRadius ?? 0;
    this.fit = options.fit;
    this.area = options.area;
    this.setReveal(options.reveal);
    this.revealedChars = this.revealMode === "typewriter" ? 0 : text.length;

    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d")!;

    this.generateMask();
    this.onRegenerate = options.onRegenerate;
    this.regenerateWhenFontLoads();
  }

  /** Cancels the pending font regeneration, if any. */
  dispose(): void {
    this.disposed = true;
  }

  /** Changes the text or its options. A typewriter reveal continues where it was. */
  setOptions(text: string, options: Omit<TextMaskOptions, "onRegenerate">): void {
    this.strength = options.strength ?? 1;
    this.text = text;
    this.font = options.font;
    this.blurRadius = options.blurRadius ?? 0;
    this.fit = options.fit;
    this.area = options.area ?? this.area;
    this.setReveal(options.reveal);
    this.revealedChars = this.revealMode === "typewriter"
      ? Math.min(this.revealedChars, text.length)
      : text.length;
    this.generateMask();
    this.regenerateWhenFontLoads();
  }

  /** Size of the grid, for `fit`. */
  setArea(area: MaskArea): void {
    if (this.area?.width === area.width && this.area.height === area.height) return;
    this.area = area;
    if (this.fit) this.generateMask();
  }

  private resolveFont(): string {
    if (!this.fit || !this.area || !this.text.trim()) return this.font;
    this.ctx.font = this.font;
    const { width, actualBoundingBoxAscent, actualBoundingBoxDescent } = this.ctx.measureText(this.text);
    const height = actualBoundingBoxAscent + actualBoundingBoxDescent;
    if (!(width > 0) || !(height > 0)) return this.font;
    const scale = this.fit * Math.min(this.area.width / width, this.area.height / height);
    return this.font.replace(/(\d*\.?\d+)px/, (_, size: string) => `${Math.max(1, Number(size) * scale).toFixed(1)}px`);
  }

  private setReveal(reveal: TextMaskRevealOptions = {}): void {
    this.revealMode = reveal.mode ?? "instant";
    this.charsPerSecond = Math.max(0.1, reveal.charsPerSecond ?? 12);
    this.revealLoop = reveal.loop ?? false;
    this.startDelayMs = Math.max(0, reveal.startDelayMs ?? 0);
  }

  private regenerateWhenFontLoads(): void {
    const fonts = document.fonts;
    if (!fonts?.load || !this.text.trim()) return;
    try {
      if (fonts.check(this.font, this.text)) return;
    } catch {
      return; // not a valid CSS font shorthand
    }
    fonts.load(this.font, this.text).then(
      () => {
        if (this.disposed) return;
        this.generateMask();
        this.onRegenerate?.();
      },
      () => {} // keep the mask drawn with the fallback font
    );
  }

  override update(delta: number): void {
    if (this.revealMode !== "typewriter") return;

    this.elapsed += delta;
    const effectiveElapsed = Math.max(0, this.elapsed - this.startDelayMs);
    const totalChars = this.text.length;
    let charsRevealed = Math.floor(effectiveElapsed * 0.001 * this.charsPerSecond);

    if (this.revealLoop && totalChars > 0) {
      const revealDurationMs = (totalChars / this.charsPerSecond) * 1000;
      const holdMs = revealDurationMs * 0.3; // brief pause fully revealed before restarting
      const cycleMs = revealDurationMs + holdMs;
      const cyclePos = effectiveElapsed % cycleMs;
      charsRevealed =
        cyclePos >= revealDurationMs
          ? totalChars
          : Math.floor(cyclePos * 0.001 * this.charsPerSecond);
    }

    charsRevealed = Math.max(0, Math.min(totalChars, charsRevealed));
    if (charsRevealed !== this.revealedChars) {
      this.revealedChars = charsRevealed;
      this.generateMask();
    }
  }

  resetReveal(): void {
    if (this.revealMode !== "typewriter") return;
    this.elapsed = 0;
    this.revealedChars = 0;
    this.generateMask();
  }

  protected onUpdate(_: number): void {}

  getVersion(): number {
    return this.version;
  }

  generateMask(): void {
    this.touch();
    const font = this.resolveFont();
    this.ctx.font = font;

    const metrics = this.ctx.measureText(this.text);

    this.width = Math.max(1, Math.ceil(metrics.width));
    this.height = Math.max(1, Math.ceil(
      metrics.actualBoundingBoxAscent +
      metrics.actualBoundingBoxDescent
    ));

    this.canvas.width = this.width;
    this.canvas.height = this.height;

    this.buffer = new Float32Array(
      this.width * this.height
    );

    if (!this.text.trim()) {
      return;
    }

    const visibleText =
      this.revealMode === "typewriter" ? this.text.slice(0, this.revealedChars) : this.text;

    this.ctx.font = font;
    this.ctx.fillStyle = "white";
    if (visibleText.length > 0) {
      this.ctx.fillText(
        visibleText,
        0,
        Math.max(1, metrics.actualBoundingBoxAscent)
      );
    }

    let imageData: ImageData;
    try {
      imageData = this.ctx.getImageData(
        0,
        0,
        this.width,
        this.height
      );
    } catch {
      return;
    }

    const data = imageData.data;

    for (let i = 0; i < this.buffer.length; i++) {
      const alpha = data[i * 4 + 3] / 255;
      this.buffer[i] = alpha;
    }

    if (this.blurRadius > 0) {
      this.buffer = boxBlur(this.buffer, this.width, this.height, this.blurRadius);
    }
  }
}
