// Benchmarks update + real Canvas 2D drawing in Chrome, using the built packages.
// Usage: npm run bench:chrome -- [--frames=40] [--shots=<dir>] [--detail [--only=<feature>] | --gpu]
// --detail measures each feature on its own instead of the full scene at several sizes.
// --throttle=<times> slows the CPU down, like a phone would be; --size=<width>x<height> changes the canvas.
// --gpu compares drawing with Canvas 2D and with WebGL2, both on the graphics card.
// Otherwise the canvas is created with willReadFrequently, so Chrome rasterizes it on the CPU: results
// are comparable between runs and machines without a GPU, but they are not GPU frame times.
/* global window, document */
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const frames = Math.max(5, Number(args.frames ?? 40));
const modules = {
  "/core.mjs": "packages/core/dist/index.mjs",
  "/effects.mjs": "packages/effects/dist/index.mjs",
  "/gpu.mjs": "packages/gpu/dist/index.mjs"
};
const html = `<!DOCTYPE html><style>body{margin:0}</style><canvas id="c"></canvas>
<script type="importmap">{"imports":{"@kinepix/core":"/core.mjs","@kinepix/effects":"/effects.mjs"}}</script>
<script type="module">
import { Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";
import { createGridDrawer } from "/gpu.mjs";
window.PE = { Engine, PixelGridEffect, createGridDrawer };
</script>`;

const server = createServer(async (req, res) => {
  const file = modules[req.url];
  if (file) {
    res.writeHead(200, { "content-type": "text/javascript" }).end(await readFile(join(process.cwd(), file)));
  } else if (req.url === "/") {
    res.writeHead(200, { "content-type": "text/html" }).end(html);
  } else {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

function run({ size = [1920, 1080], gap, dpr, frames, config, ripples = 0, warmup = 20, drawer = null }) {
  const [width, height] = size;
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { willReadFrequently: !drawer });
  const engine = new window.PE.Engine({ canvas, width, height, devicePixelRatio: dpr, clearColor: "#15183f" });
  const base = { colors: ["#5fe0e0", "#2f97b5", "#ff9452", "#5a3f8a"], gap, expandEase: 0.08, breathSpeed: 1 };
  const effect = new window.PE.PixelGridEffect(engine, width, height, config ? { ...base, ...config } : {
    ...base,
    organicNoise: { enabled: true, falloff: "none", pattern: "waves", strength: 0.35, speed: 0.001 },
    hoverEffects: { mode: "reactive", radius: 170, strength: 1, displace: 14, interactionScope: "all" },
    breathing: { enabled: true },
    textMask: { text: "PIXEL", font: "700 420px Arial", strength: 1.5, blurRadius: 2 },
    initialMask: "text"
  });
  const webgl = drawer === "webgl2" ? window.PE.createGridDrawer() : null;
  effect.setDrawer(webgl);
  engine.addEntity(effect);
  const mouse = engine.getInput().getMouse();
  Object.assign(mouse, { x: width / 2, y: height / 2, inside: true });

  for (let i = 0; i < ripples; i++) effect.triggerRipple(250 + i * 280, height / 2);

  const step = 1000 / 60;
  const samples = { update: [], draw: [] };
  if (drawer) {
    // Reading every frame would move the canvas to the CPU, so only the whole run is timed
    let updating = 0;
    let start = 0;
    let script = 0;
    for (let i = -warmup; i < frames; i++) {
      if (i === 0) {
        ctx.getImageData(0, 0, 1, 1);
        updating = script = 0;
        start = performance.now();
      }
      const a = performance.now();
      engine.update(step);
      const b = performance.now();
      engine.render(1, step);
      updating += b - a;
      script += performance.now() - b;
    }
    ctx.getImageData(0, 0, 1, 1);
    const total = performance.now() - start;
    if (webgl && webgl.getBackend() !== "webgl2") throw new Error("WebGL2 with a graphics card is not available");
    return { cells: effect.getDebugSnapshot().totalCells, update: updating / frames, script: script / frames, draw: (total - updating) / frames };
  }
  for (let i = -warmup; i < frames; i++) {
    const a = performance.now();
    engine.update(step);
    const b = performance.now();
    engine.render(1, step);
    ctx.getImageData(0, 0, 1, 1); // forces the recorded draw calls to be rasterized now
    const c = performance.now();
    if (i < 0) continue;
    samples.update.push(b - a);
    samples.draw.push(c - b);
  }
  const at = (list, q) => [...list].sort((x, y) => x - y)[Math.floor((list.length - 1) * q)];
  const cells = effect.getDebugSnapshot().totalCells;
  const resizeStart = performance.now();
  effect.resize(width - gap, height);
  return {
    gap,
    dpr,
    cells,
    update: at(samples.update, 0.5),
    updateMax: Math.max(...samples.update),
    draw: at(samples.draw, 0.5),
    drawP95: at(samples.draw, 0.95),
    resize: performance.now() - resizeStart
  };
}

const noise = (pattern) => ({ organicNoise: { enabled: true, falloff: "none", pattern, strength: 0.35 } });
const withEffect = (name, options = {}) => ({ ...noise("waves"), effects: { [name]: { enabled: true, scope: "all", ...options } } });
const features = {
  "idle, growing": {},
  "idle": {},
  "noise: waves": noise("waves"),
  "noise: perlin": noise("perlin"),
  "noise: cells": noise("cells"),
  "noise: turbulence": noise("turbulence"),
  "text mask": { textMask: { text: "PIXEL", font: "700 420px Arial", strength: 1.5 }, initialMask: "text" },
  "travel between masks": {
    textMasks: ["PIXEL", "VIAJE"].map((text, i) => ({ id: String(i), text, font: "700 520px Arial", strength: 3 })),
    maskTimeline: { enabled: true, steps: [0, 1].map((i) => ({ maskId: String(i), holdMs: 500, transition: { mode: "travel", durationMs: 900 } })) }
  },
  "depth": { ...noise("waves"), depth: { enabled: true } },
  "breathing": { breathing: { enabled: true, radius: 900, radiusY: 900 } },
  "reactive hover": { ...noise("waves"), hoverEffects: { mode: "reactive", radius: 300, interactionScope: "all" } },
  "6 ripples": noise("waves"),
  ...Object.fromEntries(
    ["paletteCycle", "chromaticBreathing", "dissolve", "waveWobble", "scanLineReveal", "magneticTrail", "gravityFallApart", "constellationConnect", "cursorSpotlight"]
      .map((name) => [name, withEffect(name)])
  ),
  "shockwaveBurst": withEffect("shockwaveBurst", { triggerMode: "hoverEnter" }),
  "glitchRgbSplit": withEffect("glitchRgbSplit", { triggerMode: "hoverEnter", radius: 300, durationMs: 2000 })
};

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: process.env.CI ? ["--no-sandbox"] : []
});
async function measure(options) {
  const { dpr = 1 } = options;
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
  page.on("pageerror", (e) => { console.error("Page error:", e.message); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.PE);
  if (args.throttle) {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: Number(args.throttle) });
  }
  return { page, result: await page.evaluate(run, { ...(args.size ? { size: args.size.split("x").map(Number) } : {}), gap: 6, dpr, frames, ...options }) };
}

const f = (n) => n.toFixed(1);

async function measureFeatures() {
  console.log(`Chrome ${browser.version()}, 1920x1080, gap 6, density 1, ${frames} frames per feature, CPU raster (median ms)`);
  console.log("Effects are measured on top of the waves noise.\n");
  console.log("| feature | cells | update | worst update | draw |\n|---|---|---|---|---|");
  for (const [name, config] of Object.entries(features)) {
    if (args.only && !name.includes(args.only)) continue;
    const { page, result } = await measure({ config, ripples: name === "6 ripples" ? 6 : 0, warmup: name === "idle" ? 400 : 20 });
    console.log(`| ${name} | ${result.cells} | ${f(result.update)} | ${f(result.updateMax)} | ${f(result.draw)} |`);
    await page.close();
  }
}

async function measureScene() {
  console.log(`Chrome ${browser.version()}, 1920x1080, ${frames} frames per scenario, CPU raster (median ms)`);
  console.log("| gap | dpr | cells | update | draw | draw p95 | draw / update | resize |\n|---|---|---|---|---|---|---|---|");
  for (const dpr of [1, 2]) {
    for (const gap of [8, 6, 4]) {
      const { page, result: r } = await measure({ gap, dpr });
      console.log(`| ${gap} | ${dpr} | ${r.cells} | ${f(r.update)} | ${f(r.draw)} | ${f(r.drawP95)} | ${(r.draw / r.update).toFixed(2)} | ${f(r.resize)} |`);
      if (args.shots) {
        await mkdir(args.shots, { recursive: true });
        await writeFile(join(args.shots, `gap${gap}-dpr${dpr}.png`), await page.screenshot());
      }
      await page.close();
    }
  }
}

async function measureBackends() {
  console.log(`Chrome ${browser.version()}, 1920x1080, ${frames} frames per scenario, drawing on the graphics card (average ms)`);
  console.log("\"script\" is the part of drawing that keeps the page busy.\n");
  console.log("| gap | dpr | cells | update | Canvas 2D | WebGL2 | script, Canvas 2D | script, WebGL2 |\n|---|---|---|---|---|---|---|---|");
  for (const dpr of [1, 2]) {
    for (const gap of [12, 6, 4]) {
      const results = [];
      for (const drawer of ["canvas2d", "webgl2"]) {
        const { page, result } = await measure({ gap, dpr, drawer, frames: Math.max(frames, 60) });
        results.push(result);
        await page.close();
      }
      const [flat, gpu] = results;
      console.log(`| ${gap} | ${dpr} | ${flat.cells} | ${f(gpu.update)} | ${f(flat.draw)} | ${f(gpu.draw)} | ${f(flat.script)} | ${f(gpu.script)} |`);
    }
  }
}

try {
  await ("gpu" in args ? measureBackends() : "detail" in args ? measureFeatures() : measureScene());
} finally {
  await browser.close();
  server.close();
}
