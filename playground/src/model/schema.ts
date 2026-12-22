/** Describes every option once. Controls, code, links, sweeps and tests are derived from it. */
export type Engine = "grid" | "field";

export interface SequenceStep {
  type: "text" | "image" | "both";
  text: string;
  image: string;
  blend: "max" | "multiply" | "add";
  holdMs: number;
  mode: "morph" | "fade" | "dissolve" | "travel";
  durationMs: number;
}

export interface ShapeEntry {
  kind: string;
  text?: string;
  image?: string;
  motion?: string;
}

export type Value = string | number | boolean | string[] | SequenceStep[] | ShapeEntry[];
/** Only the options that differ from their default, by path. */
export type Values = Record<string, Value>;

interface Base<T extends Value> {
  /** `grid.*`, `influence.*`, `react.*`, `canvas.*`, `field.*`: goes to the library as is. Others are read by the playground. */
  path: string;
  label: string;
  default: T;
  hint?: string;
  /** Hidden when it returns false. */
  when?: (get: (path: string) => Value) => boolean;
}
export interface RangeOption extends Base<number> { type: "range"; min: number; max: number; step: number; unit?: string }
export interface SelectOption extends Base<string> { type: "select"; options: ReadonlyArray<readonly [value: string, label: string]> }
export interface ToggleOption extends Base<boolean> { type: "toggle" }
export interface ColorOption extends Base<string> { type: "color" }
export interface PaletteOption extends Base<string[]> { type: "palette" }
export interface TextOption extends Base<string> { type: "text" }
export interface ImageOption extends Base<string> { type: "image" }
export interface SequenceOption extends Base<SequenceStep[]> { type: "sequence" }
export interface ShapesOption extends Base<ShapeEntry[]> { type: "shapes" }

export type Option =
  | RangeOption | SelectOption | ToggleOption | ColorOption | PaletteOption
  | TextOption | ImageOption | SequenceOption | ShapesOption;

export interface Group {
  id: string;
  title: string;
  tab: string;
  hint?: string;
  /** The option that turns the whole group on and off. */
  toggle?: ToggleOption;
  options: Option[];
}

export const range = (path: string, label: string, value: number, min: number, max: number, step: number, extra: Partial<RangeOption> = {}): RangeOption =>
  ({ type: "range", path, label, default: value, min, max, step, ...extra });
export const toggle = (path: string, label: string, value: boolean, extra: Partial<ToggleOption> = {}): ToggleOption =>
  ({ type: "toggle", path, label, default: value, ...extra });
export const select = (path: string, label: string, value: string, options: SelectOption["options"], extra: Partial<SelectOption> = {}): SelectOption =>
  ({ type: "select", path, label, default: value, options, ...extra });
export const palette = (path: string, label: string, value: string[], extra: Partial<PaletteOption> = {}): PaletteOption =>
  ({ type: "palette", path, label, default: value, ...extra });

export const optionsOf = (groups: readonly Group[]): Option[] =>
  groups.flatMap((group) => (group.toggle ? [group.toggle, ...group.options] : group.options));

export const sameValue = (a: Value | undefined, b: Value | undefined): boolean =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

/** Values to show side by side when sweeping an option. */
export function sweepValues(option: Option): Value[] {
  if (option.type === "toggle") return [false, true];
  if (option.type === "select") return option.options.map(([value]) => value);
  if (option.type !== "range") return [];
  const decimals = (String(option.step).split(".")[1] ?? "").length;
  const values = Array.from({ length: 6 }, (_, i) => {
    const raw = option.min + ((option.max - option.min) * i) / 5;
    return Number((Math.round((raw - option.min) / option.step) * option.step + option.min).toFixed(decimals));
  });
  return [...new Set(values)];
}
