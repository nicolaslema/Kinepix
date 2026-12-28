/** Draws a scene with Canvas 2D and with WebGL2 and compares them. Used by scripts/grid-parity.mjs. */
import { Engine } from "@kinepix/core";
import { defineEffect, PixelGridEffect } from "@kinepix/effects";
import { createGridDrawer } from "@kinepix/gpu";
import { resolvePixelGridOptions } from "@kinepix/react";
import { buildGrid } from "./model/build";
import { scenesFor } from "./model/scenes";
import { withSeed } from "./model/seed";

export interface Difference {
  frame: number;
  /** Largest difference of a color channel, from 0 to 255. */
  max: number;
  /** Average difference over the whole canvas. */
  mean: number;
  /** Share of pixels that differ by more than 8 levels, in %. */
  visible: number;
  /** Cells drawn, to notice an empty comparison. */
  active: number;
}

/** Uses everything that an effect of one's own can change, with colors that never repeat. */
const rainbow = defineEffect({
  name: "rainbow",
  defaults: { size: 9 },
  create({ options }) {
    let time = 0;
    return {
      update(delta) { time += delta; },
      apply(cells) {
        for (let i = 0; i < cells.count; i++) {
          const wave = Math.sin(cells.x[i] * 0.02 + time * 0.003) + Math.cos(cells.y[i] * 0.03);
          cells.targetSize[i] = options.size * Math.max(0, wave);
          cells.offsetY[i] = wave * 4;
          cells.opacity[i] = 0.7 + wave * 0.15;
          cells.setColor(i, `hsl(${Math.round(cells.x[i] / 40) * 20 + time * 0.05} 80% 60%)`);
        }
      }
    };
  }
});
const CUSTOM = "An effect of one's own";

export const sceneNames = (): string[] => [...scenesFor("grid").map(({ name }) => name), CUSTOM];

const [WIDTH, HEIGHT] = [960, 600];
const SAMPLES = [12, 60, 130, 210];

/**
 * The canvas is drawn on the CPU, where fillRect is exact. Otherwise Chrome would start on the
 * graphics card, with other corners, and change to the CPU after a few reads.
 */
export async function compareScene(name: string, devicePixelRatio: number, pictures = false): Promise<{ differences: Difference[]; pictures: string[] }> {
  const custom = { values: { "grid.gap": 10, "grid.canvasBackground": "#101020" } };
  const scene = name === CUSTOM ? custom : scenesFor("grid").find((candidate) => candidate.name === name);
  if (!scene) throw new Error(`Unknown scene "${name}"`);
  const { config, influenceOptions } = resolvePixelGridOptions({ ...buildGrid(scene.values), ...(name === CUSTOM ? { effects: [rainbow()] } : {}) });

  const [flat, gpu] = [false, true].map((webgl) => {
    const canvas = document.createElement("canvas");
    canvas.getContext("2d", { willReadFrequently: true });
    const engine = new Engine({ canvas, width: WIDTH, height: HEIGHT, devicePixelRatio });
    const effect = withSeed(() => new PixelGridEffect(engine, WIDTH, HEIGHT, config, influenceOptions));
    const drawer = webgl ? createGridDrawer({ software: true, minCells: 0 }) : null;
    effect.setDrawer(drawer);
    engine.addEntity(effect);
    return { canvas, engine, effect, drawer, mouse: engine.getInput().getMouse() as { x: number; y: number; inside: boolean; isDown: boolean } };
  });
  await document.fonts.ready;
  await new Promise((done) => setTimeout(done, 150)); // images of the masks

  const differences: Difference[] = [];
  const shots: string[] = [];
  for (let frame = 0; frame <= SAMPLES[SAMPLES.length - 1]; frame++) {
    for (const { engine, effect, mouse } of [flat, gpu]) {
      Object.assign(mouse, { inside: frame > 20 && frame < 180, x: WIDTH * 0.25 + frame * 2.3, y: HEIGHT * 0.5, isDown: frame === 50 });
      if (frame === 45) effect.triggerRipple(WIDTH * 0.6, HEIGHT * 0.4);
      const internal = engine as unknown as { update(delta: number): void; render(alpha: number, delta: number): void };
      internal.update(1000 / 60);
      if (SAMPLES.includes(frame)) internal.render(0.37, 16);
    }
    if (!SAMPLES.includes(frame)) continue;
    if (gpu.drawer?.getBackend() !== "webgl2") throw new Error("The scene was not drawn with WebGL2");
    const [a, b] = [flat, gpu].map(({ canvas }) =>
      (canvas.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, canvas.width, canvas.height).data
    );
    let [max, sum, visible] = [0, 0, 0];
    for (let i = 0; i < a.length; i += 4) {
      const worst = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      max = Math.max(max, worst);
      sum += worst;
      if (worst > 8) visible++;
    }
    const pixels = a.length / 4;
    differences.push({ frame, max, mean: sum / pixels, visible: (visible * 100) / pixels, active: gpu.effect.getDebugSnapshot().activeCells });
    if (pictures) shots.push(flat.canvas.toDataURL(), gpu.canvas.toDataURL());
  }
  flat.engine.destroy();
  gpu.engine.destroy();
  return { differences, pictures: shots };
}
