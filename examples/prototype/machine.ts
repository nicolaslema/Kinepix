import { voxelFit, voxelShape, type Rgb } from "@kinepix/gpu";
import { CREAM, CYAN, DEEP_CYAN, DEEP_ORANGE, INDIGO, ORANGE, PURPLE, STARS } from "./palette";

function checker(x: number, y: number, z: number, size = 0.12): boolean {
  return ((Math.floor(x / size + 99) + Math.floor(y / size + 99) + Math.floor(z / size + 99)) & 1) === 1;
}

function solid(x: number, y: number, z: number): Rgb | null {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);

  // Body
  if (ax < 0.42 && ay < 0.42 && az < 0.42) {
    if (Number(ax > 0.37) + Number(ay > 0.37) + Number(az > 0.37) > 1) return PURPLE;
    if (Math.max(ax, ay, az) === ay) return DEEP_ORANGE;
    return checker(x, y, z) ? ORANGE : CREAM;
  }

  const aroundX = Math.hypot(y, z);
  const aroundY = Math.hypot(x, z);
  const aroundZ = Math.hypot(x, y);

  // Side wheels
  if (ax >= 0.42 && ax < 0.74) {
    if (ax < 0.6 && aroundX < 0.22) return ax % 0.08 < 0.04 ? CYAN : DEEP_CYAN;
    if (ax >= 0.6 && aroundX < 0.33) {
      return aroundX < 0.09 ? INDIGO : aroundX < 0.15 ? ORANGE : aroundX < 0.24 ? PURPLE : CYAN;
    }
  }
  // Front and back lenses
  if (az >= 0.42 && az < 0.54 && aroundZ < 0.31) {
    return aroundZ < 0.12 ? INDIGO : aroundZ < 0.16 ? ORANGE : aroundZ < 0.2 ? INDIGO : CYAN;
  }
  // Lid
  if (y >= 0.42 && y < 0.88) {
    if (y < 0.56 && aroundY < 0.25) return CYAN;
    if (y >= 0.56 && y < 0.62 && aroundY < 0.42) return CYAN;
    if (y >= 0.62 && y < 0.78 && aroundY < 0.46) {
      return Math.floor(Math.atan2(z, x) * 4 + 99) & 1 ? ORANGE : CREAM;
    }
    if (y >= 0.78 && y < 0.82 && aroundY < 0.4) return PURPLE;
  }
  // Base
  if (y <= -0.42 && y > -0.8) {
    if (y > -0.62 && aroundY < 0.32) return ay % 0.1 < 0.05 ? ORANGE : DEEP_ORANGE;
    if (y <= -0.62 && aroundY < 0.2) return DEEP_CYAN;
  }
  return null;
}

export const machine = voxelShape({
  sample: solid,
  offsetY: -0.08,
  rest(builder, { count, aspect, random }) {
    const fit = voxelFit(aspect);
    while (builder.length < count * 0.9) {
      const angle = random() * 6.283;
      const radius = 1.05 + random() * random() * 0.5;
      builder.add(
        Math.cos(angle) * radius * fit,
        (random() - 0.5) * 0.06 - 0.08,
        Math.sin(angle) * radius * fit,
        0.005 + random() * 0.007,
        random() > 0.6 ? ORANGE : CYAN
      );
    }
    builder.fillWithStars(STARS);
  }
});
