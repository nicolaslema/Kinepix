import { CAMERA_DISTANCE, shapeFromFunction } from "@kinepix/gpu";
import { CREAM, DEEP_CYAN, DEEP_ORANGE, INDIGO, ORANGE, PURPLE } from "./palette";

export const waves = shapeFromFunction((builder, { count, aspect }) => {
  const rows = Math.round(Math.sqrt(count / 2.2));
  const columns = Math.floor(count / rows);
  for (let r = 0; r < rows; r++) {
    const depth = r / rows;
    const z = 1.1 - 8 * Math.pow(depth, 1.5);
    const width = ((aspect * (CAMERA_DISTANCE - z)) / CAMERA_DISTANCE) * 1.12;
    for (let c = 0; c < columns; c++) {
      const x = (((c + 0.5) / columns) * 2 - 1) * width;
      const tone = 0.5 + 0.5 * Math.sin(x * 1.7 + z * 1.3);
      const color =
        tone > 0.8 ? CREAM : tone > 0.55 ? ORANGE : tone > 0.35 ? DEEP_ORANGE : depth < 0.3 ? PURPLE : DEEP_CYAN;
      builder.add(x, -0.5, z, Math.min(0.034, ((width * 2) / columns) * 0.8), color);
    }
  }
  while (builder.length < count) builder.add(0, -2, -3, 0, INDIGO);
}, { waves: true });
