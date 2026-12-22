// Benchmarks update + real Canvas 2D drawing in Chrome, using the built packages.
// Usage: npm run bench:chrome -- [--frames=40] [--shots=<dir>]
// The canvas is created with willReadFrequently, so Chrome rasterizes it on the CPU: results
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
  "/effects.mjs": "packages/effects/dist/index.mjs"
};
const html = `<!DOCTYPE html><style>body{margin:0}</style><canvas id="c"></canvas>
<script type="importmap">{"imports":{"@pixel-engine/core":"/core.mjs","@pixel-engine/effects":"/effects.mjs"}}</script>
<script type="module">
import { PixelEngine } from "@pixel-engine/core";
import { PixelGridEffect } from "@pixel-engine/effects";
window.PE = { PixelEngine, PixelGridEffect };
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

function run({ gap, dpr, frames }) {
  const [width, height] = [1920, 1080];
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const engine = new window.PE.PixelEngine({ canvas, width, height, devicePixelRatio: dpr, clearColor: "#15183f" });
  const effect = new window.PE.PixelGridEffect(engine, width, height, {
    colors: ["#5fe0e0", "#2f97b5", "#ff9452", "#5a3f8a"],
    gap,
    expandEase: 0.08,
    breathSpeed: 1,
    organicNoise: { enabled: true, falloff: "none", pattern: "waves", strength: 0.35, speed: 0.001 },
    hoverEffects: { mode: "reactive", radius: 170, strength: 1, displace: 14, interactionScope: "all" },
    breathing: { enabled: true },
    textMask: { text: "PIXEL", font: "700 420px Arial", strength: 1.5, blurRadius: 2 },
    initialMask: "text"
  });
  engine.addEntity(effect);
  const mouse = engine.getInput().getMouse();
  Object.assign(mouse, { x: width / 2, y: height / 2, inside: true });

  const step = 1000 / 60;
  const samples = { update: [], draw: [] };
  for (let i = -20; i < frames; i++) {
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
    draw: at(samples.draw, 0.5),
    drawP95: at(samples.draw, 0.95),
    resize: performance.now() - resizeStart
  };
}

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: process.env.CI ? ["--no-sandbox"] : []
});
try {
  console.log(`Chrome ${browser.version()}, 1920x1080, ${frames} frames per scenario, CPU raster (median ms)`);
  console.log("| gap | dpr | cells | update | draw | draw p95 | draw / update | resize |\n|---|---|---|---|---|---|---|---|");
  for (const dpr of [1, 2]) {
    for (const gap of [8, 6, 4]) {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
      page.on("pageerror", (e) => { console.error("Page error:", e.message); process.exitCode = 1; });
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.waitForFunction(() => window.PE);
      const r = await page.evaluate(run, { gap, dpr, frames });
      const f = (n) => n.toFixed(1);
      console.log(`| ${gap} | ${dpr} | ${r.cells} | ${f(r.update)} | ${f(r.draw)} | ${f(r.drawP95)} | ${(r.draw / r.update).toFixed(2)} | ${f(r.resize)} |`);
      if (args.shots) {
        await mkdir(args.shots, { recursive: true });
        await writeFile(join(args.shots, `gap${gap}-dpr${dpr}.png`), await page.screenshot());
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
