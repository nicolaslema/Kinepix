// Uso: node parity.mjs <carpeta-referencia> <carpeta-candidata> [umbral %] [--interaccion]
// --interaccion agrega capturas con puntero y pulsos; la candidata también debe exponer __t.seek(p, segundos).
// La candidata debe exponer <canvas id="gl">, el radio #n-30 y window.__t.shot(p).
/* global window, document, PointerEvent */
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { extname, join, posix } from "node:path";
import { chromium } from "playwright-core";
import { PNG } from "pngjs";

const [refDir, candDir, limit = "0.5"] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const interaction = process.argv.includes("--interaccion");
if (!refDir || !candDir) throw new Error("Faltan las carpetas a comparar");
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const serve = (root) => new Promise((done) => {
  const server = createServer(async (req, res) => {
    const path = posix.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (path.includes("..")) return res.writeHead(403).end();
    try {
      const body = await readFile(join(root, path.endsWith("/") ? path + "index.html" : path));
      res.writeHead(200, { "content-type": types[extname(path)] ?? (path.endsWith("/") ? "text/html" : "application/octet-stream") }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(0, "127.0.0.1", () => done(server));
});

// Math.random con semilla: las dos páginas deben consumirlo en el mismo orden
const seed = `{let s=1;Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};window.__seed=v=>{s=v}}`;
// Error interno de Chrome con SwiftShader: las páginas comparadas no llaman a blitFramebuffer
const chromeBlit = /GL_INVALID_OPERATION: glBlitFramebuffer: Blit feedback loop/;
const sizes = [[1280, 760], [400, 780]];
const steps = [0, 1 / 6, 1 / 3, 2 / 3, 1];

async function capture(browser, root) {
  const server = await serve(root);
  const shots = [];
  for (const [width, height] of sizes) {
    const page = await browser.newPage({ viewport: { width, height } });
    const glMessages = [];
    page.on("console", (m) => { if (/GL_INVALID|GL_OUT_OF_MEMORY|WebGL: /.test(m.text())) glMessages.push(m.text()); });
    page.on("pageerror", (e) => { console.error("Error en la página:", e.message); process.exitCode = 1; });
    await page.addInitScript(seed);
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__t && document.fonts.status === "loaded");
    await page.waitForTimeout(2500);
    for (const p of steps) {
      const glError = await page.evaluate((q) => {
        document.getElementById("n-30").checked = true;
        window.__seed(1);
        return window.__t.shot(q);
      }, p);
      if (glError) {
        await page.waitForTimeout(200); // los mensajes de consola llegan después
        if (!glMessages.length || !glMessages.every((m) => chromeBlit.test(m)))
          throw new Error(`Error de WebGL ${glError}: ${glMessages.join(" | ") || "sin detalle"}`);
        console.warn(`Aviso: error interno de Chrome ignorado en ${width}-${Math.round(p * 100)} (blit)`);
      }
      const png = await page.locator("#gl").screenshot({ style: "main,#hud{visibility:hidden!important}" });
      shots.push({ name: `${width}-${Math.round(p * 100)}`, png });
    }
    for (const p of interaction ? [0, 1 / 3, 2 / 3, 1] : []) {
      const glError = await page.evaluate((q) => {
        window.__seed(1);
        window.__t.shot(q);
        const send = (type, x, y) => document.body.dispatchEvent(
          new PointerEvent(type, { bubbles: true, clientX: x * window.innerWidth, clientY: y * window.innerHeight })
        );
        send("pointermove", 0.3, 0.3);
        send("pointermove", 0.4, 0.35);
        send("pointerdown", 0.6, 0.4);
        return window.__t.seek(q, 0.3);
      }, p);
      if (glError) throw new Error(`Error de WebGL ${glError} con interacción`);
      const png = await page.locator("#gl").screenshot({ style: "main,#hud{visibility:hidden!important}" });
      shots.push({ name: `${width}-${Math.round(p * 100)}-i`, png });
    }
    await page.close();
  }
  server.close();
  return shots;
}

// Render por software para que el resultado no dependa de la placa de video
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(process.env.CI ? ["--no-sandbox"] : [])]
});
try {
  const a = await capture(browser, refDir);
  const b = await capture(browser, candDir);
  await mkdir("parity-out", { recursive: true });
  for (let i = 0; i < a.length; i++) {
    const x = PNG.sync.read(a[i].png), y = PNG.sync.read(b[i].png);
    let bad = 0;
    if (x.width !== y.width || x.height !== y.height) bad = x.width * x.height;
    else for (let k = 0; k < x.data.length; k += 4)
      if (Math.max(...[0, 1, 2].map((c) => Math.abs(x.data[k + c] - y.data[k + c]))) > 16) bad++;
    const pct = (100 * bad) / (x.width * x.height);
    const ok = pct <= Number(limit);
    if (!ok) process.exitCode = 1;
    console.log(`${ok ? "OK   " : "FALLA"} ${a[i].name.padEnd(9)} ${pct.toFixed(4)} %`);
    await writeFile(`parity-out/${a[i].name}-ref.png`, a[i].png);
    await writeFile(`parity-out/${a[i].name}-cand.png`, b[i].png);
  }
} finally { await browser.close(); }
