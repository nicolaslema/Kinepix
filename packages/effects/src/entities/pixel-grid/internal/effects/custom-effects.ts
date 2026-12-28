import { isEqual } from "../../../../utils/is-equal";
import type { Cells, CustomEffect, CustomEffectParts, EffectPointer, GridCells } from "../../../custom-effect";
import type { PixelCellBuffer } from "../cell-buffer";
import type { PixelGridPostEffect } from "./types";

export interface CustomEffectsParams {
  pointer: EffectPointer;
  getSize(): { columns: number; rows: number };
  onError(name: string, error: unknown): void;
}

export interface CustomEffects {
  /** Effects are recognized by name: the ones that stay keep their state. */
  set(list: readonly CustomEffect[]): PixelGridPostEffect[];
}

export function createCustomEffects(params: CustomEffectsParams): CustomEffects {
  let current = new Map<string, HostedEffect>();
  return {
    set(list) {
      const next = new Map<string, HostedEffect>();
      for (const effect of list) {
        const known = current.get(effect.name);
        const kept = known?.accept(effect) ? known : new HostedEffect(effect, params);
        next.set(effect.name, kept);
      }
      for (const [name, effect] of current) if (next.get(name) !== effect) effect.dispose();
      current = next;
      return [...next.values()];
    }
  };
}

/** Runs an effect that somebody else wrote. If it fails it is turned off, and the grid goes on. */
class HostedEffect implements PixelGridPostEffect {
  readonly id: string;
  readonly order = Infinity;
  private readonly create: CustomEffect["create"];
  /** The same object for as long as the effect lives, so that it can keep it. */
  private readonly options: Record<string, unknown>;
  private parts: CustomEffectParts | null = null;
  private cells: { buffer: PixelCellBuffer; view: GridCells } | null = null;
  private travelers: { buffer: PixelCellBuffer; view: Cells } | null = null;

  constructor(effect: CustomEffect, private readonly params: CustomEffectsParams) {
    this.id = effect.name;
    this.create = effect.create;
    this.options = { ...effect.options };
    this.start();
  }

  private start(): void {
    this.guard(() => {
      this.parts = this.create({ options: this.options as never, pointer: this.params.pointer });
    });
  }

  /** Takes new options. False if it is another effect with the same name. */
  accept({ create, options }: CustomEffect): boolean {
    if (create !== this.create) return false;
    if (isEqual(options, this.options)) return true;
    for (const key of Object.keys(this.options)) if (!(key in options)) delete this.options[key];
    Object.assign(this.options, options);
    if (!this.parts) this.start(); // it failed with the previous ones
    return true;
  }

  update(delta: number): void {
    if (this.parts?.update) this.guard(() => this.parts?.update?.(delta));
  }

  apply(buffer: PixelCellBuffer): void {
    if (this.parts) this.guard(() => this.parts?.apply(this.getCells(buffer)));
  }

  applyToTravelers(buffer: PixelCellBuffer): void {
    if (!this.parts?.applyToTravelers) return;
    if (this.travelers?.buffer !== buffer) this.travelers = { buffer, view: createView(buffer) };
    const { view } = this.travelers;
    this.guard(() => this.parts?.applyToTravelers?.(view));
  }

  resize(buffer: PixelCellBuffer, map: Int32Array): void {
    if (this.parts?.resize) this.guard(() => this.parts?.resize?.(this.getCells(buffer), map));
  }

  isIdle(hasActiveCells: boolean): boolean {
    if (!this.parts) return true;
    return this.guard(() => this.parts?.isIdle?.(hasActiveCells) ?? false) ?? true;
  }

  dispose(): void {
    const { parts } = this;
    this.parts = null;
    if (parts?.dispose) this.guard(() => parts.dispose?.());
  }

  private getCells(buffer: PixelCellBuffer): GridCells {
    if (this.cells?.buffer !== buffer) this.cells = { buffer, view: { ...createView(buffer), ...this.params.getSize() } };
    return this.cells.view;
  }

  private guard<Result>(run: () => Result): Result | undefined {
    try {
      return run();
    } catch (error) {
      this.parts = null;
      this.params.onError(this.id, error);
      return undefined;
    }
  }
}

function createView({ count, gap, x, y, size, targetSize, offsetX, offsetY, opacity, color, colors }: PixelCellBuffer): Cells {
  return {
    count, gap, x, y, size, targetSize, offsetX, offsetY, opacity,
    setColor(index, css) {
      color[index] = colors.addTemporary(css);
    }
  };
}
