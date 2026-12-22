import { shapeFromFunction, type Rgb } from "@kinepix/gpu";
import {
  CREAM, CYAN, DEEP_CYAN, FAR_HILLS, INDIGO, NEAR_HILLS, ORANGE, SKY, SUN, WHITE
} from "./palette";

const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

function ridge(x: number, scale: number, offset: number): number {
  let height = 0;
  let amplitude = 1;
  for (let i = 0; i < 4; i++) {
    const q = x * scale + offset + i * 7.3;
    height += Math.abs((((q % 2) + 2) % 2) - 1) * amplitude;
    amplitude *= 0.42;
    scale *= 2.13;
  }
  return height / 1.65;
}

function cloud(x: number, y: number, cx: number, cy: number, width: number): Rgb | null {
  const u = (x - cx) / width;
  const k = (y - cy) / width;
  const inside =
    k > -0.12 && k < 0.34 * Math.exp(-u * u * 3) * (1 + 0.45 * Math.sin(u * 11)) && Math.abs(u) < 1;
  if (!inside) return null;
  return k > 0.13 ? CREAM : CYAN;
}

function circuitFloor(x: number, y: number): Rgb {
  const z = 0.22 / (-y - 0.38);
  const gx = x * z * 4.2;
  const gz = z * 7;
  const line = Math.abs(gx - Math.round(gx)) < 0.09 * z + 0.03 || Math.abs(gz - Math.round(gz)) < 0.1;
  const hash = Math.sin(Math.floor(gx) * 127.1 + Math.floor(gz) * 311.7) * 43758.5;
  const q = hash - Math.floor(hash);
  if (line) return q > 0.8 ? ORANGE : DEEP_CYAN;
  return q > 0.93 ? ORANGE : q > 0.86 ? CYAN : INDIGO;
}

function colorAt(x: number, y: number, column: number, row: number): Rgb {
  const dither = DITHER[(column & 3) * 4 + (row & 3)];
  const far = -0.36 + 0.62 * ridge(x, 0.95, 0.35) * (0.45 + 0.55 * Math.min(1, Math.abs(x) * 1.1));
  const near = -0.62 + 0.42 * ridge(x, 1.5, 1.9) * (0.3 + 0.7 * Math.min(1, Math.abs(x)));
  if ((y < -0.52 && y < near - 0.02) || y < -0.6) return circuitFloor(x, y);
  if (y < near) return NEAR_HILLS[Math.min(2, Math.floor((near - y) * 5 + dither))];
  if (y < far) return FAR_HILLS[Math.min(2, Math.floor((far - y) * 4.2 + dither * ((x * 7) % 1 > 0 ? 1 : 0.7)))];

  if (Math.hypot(x, y + 0.12) < 0.34) {
    return y < -0.02 && Math.floor((y + 1) * 30) % 3 === 0 ? SKY[7] : SUN;
  }
  const clouds = cloud(x, y, -1.05, 0.2, 0.42) ?? cloud(x, y, 1.2, 0.32, 0.5) ?? cloud(x, y, 0.5, 0.46, 0.2);
  if (clouds) return clouds;

  const star = Math.sin(column * 12.9898 + row * 78.233) * 43758.5;
  if (y > 0.25 && star - Math.floor(star) > 0.9965) return WHITE;
  const height = (1 - (y + 0.3) / 1.15) * 7.4;
  return SKY[Math.max(0, Math.min(7, Math.floor(height + dither - 0.5)))];
}

export const landscape = shapeFromFunction(function* (builder, { count, aspect }) {
  const columns = Math.floor(Math.sqrt(count * aspect));
  const rows = Math.floor(count / columns);
  const width = (2 * aspect) / columns;
  const height = 2 / rows;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const x = -aspect + (c + 0.5) * width;
      const y = -1 + (r + 0.5) * height;
      builder.add(x, y, 0, Math.max(width, height) * 1.04, colorAt(x, y, c, r));
    }
    if (c % 32 === 31) yield;
  }
  while (builder.length < count) builder.add(0, -1.2, 0, 0, INDIGO);
}, { breathe: true });
