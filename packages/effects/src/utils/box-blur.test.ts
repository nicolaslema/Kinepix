import { describe, expect, it } from "vitest";
import { boxBlur } from "./box-blur";

/** The original square-window blur, kept here as the reference implementation. */
function squareWindowBlur(source: Float32Array, width: number, height: number, radius: number): Float32Array {
  const out = new Float32Array(source.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          sum += source[ny * width + nx];
          count++;
        }
      }
      out[y * width + x] = sum / count;
    }
  }
  return out;
}

function pattern(length: number): Float32Array {
  return Float32Array.from({ length }, (_, i) => {
    const v = Math.sin(i * 12.9898) * 43758.5453;
    return v - Math.floor(v) > 0.5 ? 1 : (v - Math.floor(v)) / 2;
  });
}

describe("boxBlur", () => {
  it.each([
    [40, 23, 1],
    [40, 23, 2],
    [17, 31, 5],
    [6, 4, 9], // window larger than the field
    [1, 12, 2],
    [12, 1, 2]
  ])("matches the square-window blur for %ix%i with radius %i", (width, height, radius) => {
    const source = pattern(width * height);
    const expected = squareWindowBlur(source, width, height, radius);
    const actual = boxBlur(source, width, height, radius);

    let worst = 0;
    for (let i = 0; i < expected.length; i++) worst = Math.max(worst, Math.abs(expected[i] - actual[i]));
    expect(worst).toBeLessThan(1e-5);
  });

  it("leaves empty areas at exactly zero", () => {
    const source = new Float32Array(60 * 5);
    source[2 * 60 + 5] = 1 / 3;
    const actual = boxBlur(source, 60, 5, 2);
    for (let y = 0; y < 5; y++) for (let x = 8; x < 60; x++) expect(actual[y * 60 + x]).toBe(0);
  });

  it("returns the source untouched for a radius below 1 and does not mutate it", () => {
    const source = pattern(20);
    expect(boxBlur(source, 5, 4, 0)).toBe(source);
    const copy = source.slice();
    boxBlur(source, 5, 4, 2);
    expect(source).toEqual(copy);
  });
});
