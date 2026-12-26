/** Colors of a moment that are kept, in case they come back. */
const MAX_TEMPORARY = 1024;

/**
 * Gives each CSS color a number, so cells store and compare integers instead of strings. Any
 * CSS color works: Canvas 2D draws with the original text.
 */
export class ColorTable {
  /** CSS text of every color, by number. Replaced by a new list when a number changes its color. */
  css: string[] = [];
  private readonly numbers = new Map<string, number>();
  /** Colors that only last a frame, with the last one that used them. The oldest go first. */
  private readonly temporary = new Map<string, number>();
  private frame = 0;
  private copiedAt = -1;

  add(color: string): number {
    this.temporary.delete(color); // from now on, something needs it for longer
    return this.numbers.get(color) ?? this.append(color);
  }

  /** Call before giving colors with `addTemporary` for a new frame. */
  startFrame(): void {
    this.frame++;
  }

  /**
   * For a color that is only needed until the next frame, like the ones of an animation. Its
   * number is used again for others later, so that the table does not grow forever.
   */
  addTemporary(color: string): number {
    const known = this.numbers.get(color);
    if (known !== undefined) {
      const usedAt = this.temporary.get(color);
      if (usedAt !== undefined && usedAt !== this.frame) {
        this.temporary.delete(color); // to the end of the list
        this.temporary.set(color, this.frame);
      }
      return known;
    }
    if (typeof CSS !== "undefined" && typeof CSS.supports === "function" && !CSS.supports("color", color)) {
      throw new Error(`"${color}" is not a CSS color.`);
    }
    const free = this.temporary.size >= MAX_TEMPORARY ? this.findOld() : undefined;
    this.temporary.set(color, this.frame);
    if (free === undefined) return this.append(color);

    const number = this.numbers.get(free) as number;
    this.temporary.delete(free);
    this.numbers.delete(free);
    if (this.copiedAt !== this.frame) {
      this.css = this.css.slice(); // so that copies kept elsewhere notice
      this.copiedAt = this.frame;
    }
    this.css[number] = color;
    this.numbers.set(color, number);
    return number;
  }

  /** The color that has not been used for the longest time, unless this frame uses them all. */
  private findOld(): string | undefined {
    const [oldest] = this.temporary;
    return oldest && oldest[1] !== this.frame ? oldest[0] : undefined;
  }

  private append(color: string): number {
    const number = this.css.length;
    this.css.push(color);
    this.numbers.set(color, number);
    return number;
  }

  /** Forgets every color. Cells must be given new numbers right after. */
  clear(): void {
    this.css = []; // a new array, so that copies kept elsewhere notice
    this.numbers.clear();
    this.temporary.clear();
  }

  addAll(colors: readonly string[]): Uint32Array {
    return Uint32Array.from(colors, (color) => this.add(color));
  }
}
