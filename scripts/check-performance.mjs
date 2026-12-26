// Fails when computing a frame of the grid gets much slower. Run after building the packages.
// Times are divided by the ones of a fixed loop, measured in between on the same machine, so that
// the limits also work in CI. They only catch large losses: to compare details, use the benchmarks.
import { createRequire } from "node:module";

// What a mask needs to draw a text: every other column is lit
const context = {
  font: "", fillStyle: "", clearRect() {}, fillRect() {}, fillText() {}, save() {}, restore() {}, setTransform() {}, scale() {},
  measureText: (text) => ({ width: text.length * 150, actualBoundingBoxAscent: 220, actualBoundingBoxDescent: 60 }),
  getImageData: (_x, _y, width, height) => ({
    data: new Uint8ClampedArray(width * height * 4).map((_, i) => ((i >> 2) % 2 ? 255 : 0))
  })
};
globalThis.window = globalThis;
globalThis.document = { createElement: () => ({ getContext: () => context, style: {} }) };
const { PixelGridEffect } = createRequire(import.meta.url)("../packages/effects/dist/index.js");

const [width, height] = [1200, 800];
const base = { colors: ["#111111", "#777777", "#eeeeee"], gap: 6, expandEase: 0.08, breathSpeed: 1 };
const noise = { organicNoise: { enabled: true, falloff: "none", strength: 0.6 } };
const texts = {
  textMasks: [{ id: "a", text: "FIRST" }, { id: "b", text: "SECOND" }],
  maskTimeline: { enabled: true, steps: ["a", "b"].map((maskId) => ({ maskId, holdMs: 1, transition: { mode: "morph", durationMs: 1e6 } })) }
};
// Each limit is about twice what it takes today, in times the fixed loop
const cases = {
  rest: { config: {}, limit: 0.1 },
  noise: { config: noise, limit: 2.7 },
  "pointer and ripples": { config: { hoverEffects: { mode: "reactive", radius: 200, displace: 14 } }, ripples: true, limit: 2.4 },
  effects: {
    config: { ...noise, breathing: { enabled: true }, effects: { waveWobble: { enabled: true }, chromaticBreathing: { enabled: true }, dissolve: { enabled: true } } },
    limit: 13
  },
  transition: { config: texts, limit: 2.6 }
};

const field = Float32Array.from({ length: 200 * 134 }, (_, i) => (i * 7919) % 101);
const smooth = new Float32Array(field.length);
function reference() {
  for (let round = 0; round < 10; round++) {
    for (let i = 200; i < field.length - 200; i++) smooth[i] = Math.sqrt(field[i - 1] + field[i + 1] + field[i - 200] + field[i + 200]) * 0.5;
  }
}
const time = (work) => {
  const start = performance.now();
  work();
  return performance.now() - start;
};
const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];
for (let i = 0; i < 100; i++) reference();

for (const [name, { config, ripples, limit }] of Object.entries(cases)) {
  const mouse = { x: 600, y: 400, inside: name !== "rest", down: false };
  const effect = new PixelGridEffect({ mouse }, width, height, { ...base, ...config }, { hover: true, ripple: true, organic: Boolean(config.organicNoise) });
  for (let i = 0; i < 150; i++) effect.update(16);
  const [frames, fixed] = [[], []];
  for (let i = 0; i < 200; i++) {
    if (ripples && i % 40 === 0) effect.triggerRipple(300 + i, 400);
    mouse.x = 500 + (i % 50) * (name === "rest" ? 0 : 4);
    frames.push(time(() => effect.update(16)));
    fixed.push(time(reference));
  }
  const cost = median(frames) / median(fixed);
  const ok = cost <= limit;
  if (!ok) process.exitCode = 1;
  console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${cost.toFixed(2)} of ${limit} (${median(frames).toFixed(2)} ms)`);
}
