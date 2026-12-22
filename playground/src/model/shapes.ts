import { fieldShape, imageShape, shapeFromFunction, textShape, voxelShape, type Rgb, type Shape, type ShapeBuilder, type ShapeMotion } from "@kinepix/gpu";
import { landscape } from "../../../examples/prototype/landscape";
import { machine } from "../../../examples/prototype/machine";
import { waves } from "../../../examples/prototype/waves";
import { findImage } from "./images";
import type { ShapeEntry } from "./schema";

const MOTIONS: Record<string, ShapeMotion> = {
  still: {},
  tilt: { tilt: [0.6, 0.4] },
  spin: { tilt: [0.6, 0.25], spin: 0.6, pitch: 0.2 },
  waves: { tilt: [0.3, 0.2], waves: true },
  breathe: { breathe: true }
};

export interface ShapeStyle {
  palette: string[];
  textDepth: number;
  stars: boolean;
}

const rgb = (color: string): Rgb => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as unknown as Rgb;

function create(entry: ShapeEntry, style: ShapeStyle): Shape {
  const color = (i: number): Rgb => rgb(style.palette[i % style.palette.length] ?? "#ffffff");
  const rest = style.stars ? (builder: ShapeBuilder) => builder.fillWithStars([color(2), color(3), color(1)]) : undefined;
  switch (entry.kind) {
    case "landscape": return landscape;
    case "machine": return machine;
    case "waves": return waves;
    case "image": return imageShape({ src: new URL(findImage(entry.image ?? "rocket").src, location.href).href, rest });
    case "sphere":
      return voxelShape({
        rest,
        sample(x, y, z) {
          const r = Math.hypot(x, y, z);
          if (r > 0.86) return null;
          const band = Math.floor((Math.atan2(z, x) + y * 3) * 2.5 + 99) % 4;
          return color(band === 0 ? 3 : band === 1 ? 4 : band === 2 ? 1 : 2);
        }
      });
    case "torus":
      return voxelShape({
        rest,
        motion: { tilt: [0.6, 0.25], spin: 0.45, pitch: 0.7 },
        sample(x, y, z) {
          const around = Math.hypot(x, z) - 0.62;
          if (Math.hypot(around, y) > 0.26) return null;
          return color(Math.floor((Math.atan2(z, x) * 8) / Math.PI + 99) % 2 ? 3 : 1);
        }
      });
    case "terrain":
      return fieldShape({
        ratio: 1.6,
        motion: { tilt: [0.5, 0.2] },
        sample({ u, v, du }, { aspect }) {
          const x = (u * 2 - 1) * (aspect + v * 3);
          const z = 1 - v * 5;
          const height = Math.sin(x * 2.1 + z) * 0.18 + Math.sin(z * 2.7 - x) * 0.14 + Math.sin(x * 5 + z * 4) * 0.05;
          return { x, y: height - 0.45, z, size: du * (aspect + v * 3) * 1.7, color: color(height > 0.16 ? 0 : height > 0.02 ? 1 : height > -0.12 ? 2 : 4) };
        }
      });
    case "galaxy":
      return shapeFromFunction((builder, { count, random }) => {
        for (let i = 0; i < count; i++) {
          const r = Math.pow(random(), 0.6);
          const angle = r * 7 + Math.floor(random() * 3) * 2.094 + (random() - 0.5) * 0.7;
          const height = (random() - 0.5) * 0.16 * (1 - r);
          builder.add(Math.cos(angle) * r * 1.25, height, Math.sin(angle) * r * 1.25, 0.004 + random() * 0.008, color(r < 0.25 ? 0 : random() > 0.5 ? 1 : 3));
        }
      }, { tilt: [0.6, 0.3], spin: 0.25, pitch: 0.75 });
    default:
      return textShape({
        lines: (entry.text?.trim() || "TEXTO").split("/").map((line) => line.trim() || " "),
        fontFamily: '"Pixelify Sans", sans-serif',
        colors: { edge: color(0), top: color(1), bottom: color(2), side: color(3), sideFar: color(4) },
        depth: style.textDepth,
        rest
      });
  }
}

const cache = new Map<string, Shape>();

/** The same description always returns the same shape, so the field only builds what changed. */
export function getShape(entry: ShapeEntry, style: ShapeStyle): Shape {
  const key = JSON.stringify([entry, style]);
  let shape = cache.get(key);
  if (!shape) {
    const base = create(entry, style);
    const motion = MOTIONS[entry.motion ?? "own"];
    shape = motion ? { ...base, motion } : base;
    if (cache.size > 60) cache.clear();
    cache.set(key, shape);
  }
  return shape;
}
