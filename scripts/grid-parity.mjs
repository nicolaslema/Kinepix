// Compares every grid scene of the playground drawn with Canvas 2D and with WebGL2, in Chrome.
// Usage: npm run test:drawers [-- --shots=<dir>] [-- --software]
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

/** Average difference allowed over the canvas, in levels of 255, and % of pixels above 8 levels. */
const LIMITS = { mean: 1, visible: 0.01 };
const shots = process.argv.find((arg) => arg.startsWith("--shots="))?.slice(8);
const software = process.argv.includes("--software") || Boolean(process.env.CI);
if (shots) await mkdir(shots, { recursive: true });

const vite = await createServer({ configFile: "playground/vite.config.ts", logLevel: "error", server: { port: 0, open: false } });
await vite.listen();
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: [...(software ? ["--use-angle=swiftshader"] : []), "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(process.env.CI ? ["--no-sandbox"] : [])]
});
let failures = 0;
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => { failures++; console.log(`FAIL  ${error.message}`); });
  page.on("console", (message) => {
    if (/GL_INVALID|WebGL: /.test(message.text())) { failures++; console.log(`FAIL  ${message.text()}`); }
  });
  await page.goto(`http://localhost:${vite.httpServer.address().port}/`);
  const names = await page.evaluate(async () => (await import("/src/parity.ts")).sceneNames());
  for (const name of names) {
    for (const ratio of [1, 1.5]) {
      const { differences, pictures } = await page.evaluate(
        async ([scene, dpr, save]) => (await import("/src/parity.ts")).compareScene(scene, dpr, save), [name, ratio, Boolean(shots)]
      );
      const worst = (key) => Math.max(...differences.map((difference) => difference[key]));
      const ok = worst("mean") <= LIMITS.mean && worst("visible") <= LIMITS.visible && worst("active") > 0;
      if (!ok) failures++;
      console.log(`${ok ? "OK   " : "FAIL "} ${name}, density ${ratio}: mean ${worst("mean").toFixed(3)}, visible ${worst("visible").toFixed(3)} %, max ${worst("max")}, up to ${worst("active")} cells`);
      for (const [i, picture] of pictures.entries()) {
        const file = `${name}-${ratio}-${differences[i >> 1].frame}-${i % 2 ? "webgl2" : "canvas2d"}.png`;
        await writeFile(join(shots, file), Buffer.from(picture.split(",")[1], "base64"));
      }
    }
  }
} finally {
  await browser.close();
  await vite.close();
}
console.log(failures ? `${failures} failures` : "Both drawers match");
if (failures) process.exitCode = 1;
