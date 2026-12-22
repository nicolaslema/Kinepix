import { CAMERA_DISTANCE, fieldShape } from "@kinepix/gpu";
import { CREAM, DEEP_CYAN, DEEP_ORANGE, ORANGE, PURPLE } from "./palette";

export const waves = fieldShape({
  ratio: 2.2,
  motion: { waves: true },
  sample({ u, v, du, dv }, { aspect }) {
    const depth = v - dv / 2;
    const z = 1.1 - 8 * Math.pow(depth, 1.5);
    const width = ((aspect * (CAMERA_DISTANCE - z)) / CAMERA_DISTANCE) * 1.12;
    const x = (u * 2 - 1) * width;
    const tone = 0.5 + 0.5 * Math.sin(x * 1.7 + z * 1.3);
    const color =
      tone > 0.8 ? CREAM : tone > 0.55 ? ORANGE : tone > 0.35 ? DEEP_ORANGE : depth < 0.3 ? PURPLE : DEEP_CYAN;
    return { x, y: -0.5, z, size: Math.min(0.034, width * 2 * du * 0.8), color };
  }
});
