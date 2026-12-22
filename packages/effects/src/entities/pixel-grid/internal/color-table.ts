/**
 * Gives each CSS color a number, so cells store and compare integers instead of strings. Any
 * CSS color works: Canvas 2D draws with the original text.
 */
export class ColorTable {
  /** CSS text of every color, by number. */
  readonly css: string[] = [];
  private readonly numbers = new Map<string, number>();

  add(color: string): number {
    let number = this.numbers.get(color);
    if (number === undefined) {
      number = this.css.length;
      this.css.push(color);
      this.numbers.set(color, number);
    }
    return number;
  }

  /** Forgets every color. Cells must be given new numbers right after. */
  clear(): void {
    this.css.length = 0;
    this.numbers.clear();
  }

  addAll(colors: readonly string[]): Uint32Array {
    return Uint32Array.from(colors, (color) => this.add(color));
  }
}
