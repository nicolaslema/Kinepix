/** A list of numbers that must not be changed. */
export interface ReadonlyNumbers {
  readonly length: number;
  readonly [index: number]: number;
}

/**
 * The cells, as an effect sees them: one list per property, with a place for each cell. It gives
 * access to the data of the grid itself, without copies. This is all that stays stable
 * between versions.
 *
 * What an effect changes lasts one frame: the next one starts again from the grid.
 */
export interface Cells {
  readonly count: number;
  /** Distance between cells, which is also the largest size that does not overlap. */
  readonly gap: number;
  /** Top left corner of the place of each cell, in pixels. */
  readonly x: ReadonlyNumbers;
  readonly y: ReadonlyNumbers;
  /** Size it has now. */
  readonly size: ReadonlyNumbers;
  /** Size it is going to. The grid takes care of growing and shrinking smoothly. 0 is off. */
  readonly targetSize: Float32Array;
  /** Displacement from its place, in pixels. */
  readonly offsetX: Float32Array;
  readonly offsetY: Float32Array;
  /** From 0 to 1. */
  readonly opacity: Float32Array;
  /** Any CSS color. */
  setColor(index: number, color: string): void;
}

/** The cells of the grid. The one in a column and a row is `column * rows + row`. */
export interface GridCells extends Cells {
  readonly columns: number;
  readonly rows: number;
}

/** Where the pointer is, in the same pixels as the cells. */
export interface EffectPointer {
  readonly x: number;
  readonly y: number;
  readonly inside: boolean;
  readonly down: boolean;
}

export interface EffectContext<Options extends object> {
  /** Always the current options: read them on every frame, and they change live. */
  readonly options: Readonly<Options>;
  readonly pointer: EffectPointer;
}

export interface CustomEffectParts {
  /** Changes the cells. Called on every frame, after the grid and the effects of the library. */
  apply(cells: GridCells): void;
  /** Advances its own clocks. `delta` is in milliseconds. Called on every step, also at rest. */
  update?(delta: number): void;
  /**
   * True when another frame would give the same result, if the rest of the grid does not change.
   * Lets the grid rest. Without it, the grid is computed and drawn on every frame.
   */
  isIdle?(hasLitCells: boolean): boolean;
  /**
   * For effects that keep something per cell: the grid has other cells. `previous[i]` is the
   * index that cell `i` had, or -1 if it is new.
   */
  resize?(cells: GridCells, previous: Int32Array): void;
  /** Same as `apply`, for the pixels in the air of a `"travel"` transition. Without it they are left alone. */
  applyToTravelers?(cells: Cells): void;
  dispose?(): void;
}

export interface CustomEffectDefinition<Options extends object> {
  /** Tells it apart from the others in the same grid. */
  name: string;
  defaults: Options;
  /** Called once for each grid that uses it. Keep its state here, in variables. */
  create(context: EffectContext<Options>): CustomEffectParts;
}

/** An effect with its options, ready for the `effects` of a grid. */
export interface CustomEffect {
  readonly name: string;
  readonly options: Readonly<Record<string, unknown>>;
  readonly create: (context: EffectContext<never>) => CustomEffectParts;
}

/**
 * Creates an effect of your own. Call it outside of your components, and use the result as a
 * function: `const sparkle = defineEffect({ ... })`, and then `effects: [sparkle({ amount: 2 })]`.
 */
export function defineEffect<Options extends object>(
  { name, defaults, create }: CustomEffectDefinition<Options>
): (options?: Partial<Options>) => CustomEffect {
  if (typeof name !== "string" || name === "") throw new Error("defineEffect needs a name.");
  if (typeof create !== "function") throw new Error(`The effect "${name}" needs a create function.`);
  return (options = {}) => {
    const given = Object.entries(options).filter(([, value]) => value !== undefined);
    return { name, options: { ...defaults, ...Object.fromEntries(given) }, create: create as CustomEffect["create"] };
  };
}

/** Keeps the entries that are effects, once each. */
export function checkCustomEffects(list: unknown, warnings: string[]): CustomEffect[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    warnings.push("customEffects must be a list. It is ignored.");
    return [];
  }
  const valid = new Map<string, CustomEffect>();
  list.forEach((entry: Partial<CustomEffect> | null | undefined, i) => {
    if (typeof entry?.name !== "string" || typeof entry.create !== "function") {
      warnings.push(`customEffects[${i}] is not an effect. Create it with defineEffect, and call it: "effects: [sparkle()]". It is ignored.`);
    } else if (valid.has(entry.name)) {
      warnings.push(`The effect "${entry.name}" is repeated. Only the first one is used.`);
    } else valid.set(entry.name, entry as CustomEffect);
  });
  return [...valid.values()];
}
