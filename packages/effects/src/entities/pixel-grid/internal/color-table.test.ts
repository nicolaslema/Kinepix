import { describe, expect, it } from "vitest";
import { ColorTable } from "./color-table";

describe("ColorTable, colors of a moment", () => {
  it("does not grow with colors that change on every frame", () => {
    const table = new ColorTable();
    const base = table.add("red");
    for (let frame = 0; frame < 5000; frame++) {
      table.startFrame();
      const numbers = [0, 1, 2].map((i) => table.addTemporary(`hsl(${frame * 3 + i} 50% 50%)`));
      expect(numbers.map((number) => table.css[number])).toEqual([0, 1, 2].map((i) => `hsl(${frame * 3 + i} 50% 50%)`));
    }
    expect(table.css.length).toBeLessThan(1100);
    expect(table.css[base]).toBe("red");
  });

  it("never takes the place of a color used in the same frame", () => {
    const table = new ColorTable();
    table.startFrame();
    const numbers = Array.from({ length: 3000 }, (_, i) => table.addTemporary(`rgb(${i} 0 0)`));
    expect(new Set(numbers).size).toBe(3000);
    numbers.forEach((number, i) => expect(table.css[number]).toBe(`rgb(${i} 0 0)`));
  });

  it("keeps a color that something else needs for longer", () => {
    const table = new ColorTable();
    table.startFrame();
    const number = table.addTemporary("blue");
    expect(table.add("blue")).toBe(number);
    for (let i = 0; i < 3000; i++) {
      table.startFrame();
      table.addTemporary(`rgb(${i} 0 0)`);
    }
    expect(table.css[number]).toBe("blue");
  });

  it("gives a new list when a place changes hands, so that copies of it notice", () => {
    const table = new ColorTable();
    for (let i = 0; i < 1024; i++) {
      table.startFrame();
      table.addTemporary(`rgb(${i} 0 0)`);
    }
    const { css } = table;
    table.startFrame();
    table.addTemporary("lime");
    expect(table.css).not.toBe(css);
    expect(table.css).toHaveLength(css.length);
  });
});
