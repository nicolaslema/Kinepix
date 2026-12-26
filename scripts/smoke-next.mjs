// Installs the packages for React in a new Next.js App Router project, builds it and opens it in
// Chrome. Usage: npm run smoke:next (needs network access and Chrome or CHROME_PATH).
/* global window, document */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const NEXT_VERSION = "16.5.3";
const app = mkdtempSync(join(tmpdir(), "kinepix-next-"));
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
const npm = (args, cwd) =>
  execFileSync(`npm ${args}`, { cwd, env, stdio: ["ignore", "ignore", "inherit"], shell: true });
const write = (path, content) => writeFileSync(join(app, path), content);

const freePort = () => new Promise((done) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
});

let server;
let browser;
try {
  npm(`pack --pack-destination "${app}" ${["@kinepix/core", "@kinepix/effects", "@kinepix/gpu", "kinepix", "@kinepix/react"].map((name) => `-w ${name}`).join(" ")}`, process.cwd());
  const tarballs = readdirSync(app).filter((file) => file.endsWith(".tgz")).map((file) => `./${file}`).join(" ");
  mkdirSync(join(app, "app"));
  write("package.json", JSON.stringify({ name: "smoke-next", private: true }));
  write("app/layout.jsx", `export default function Layout({ children }) {
  return <html lang="en"><body style={{ margin: 0 }}>{children}</body></html>;
}`);
  // A Server Component that renders the client one
  write("app/page.jsx", `import { PixelGrid } from "@kinepix/react";
import { Scene } from "./scene";
export default function Page() {
  return <>
    <Scene />
    <div id="grid" style={{ position: "fixed", right: 0, top: 0, width: 200, height: 120 }}>
      <PixelGrid colors={["#0000ff"]} background="#ffffff" gap={10} noise={{ strength: 9 }} text="HI"><b>Content</b></PixelGrid>
    </div>
  </>;
}`);
  write("app/scene.jsx", `"use client";
import { useRef } from "react";
import { shapeFromFunction } from "@kinepix/gpu";
import { PixelField, useScrollProgress } from "@kinepix/gpu/react";
const square = (color) => shapeFromFunction((builder, { count }) => {
  const side = Math.floor(Math.sqrt(count));
  for (let i = 0; i < side * side; i++) builder.add((i % side) / side - 0.5, Math.floor(i / side) / side - 0.5, 0, 2.4 / side, color);
});
const shapes = [square([255, 0, 0]), square([0, 255, 0])];
export function Scene() {
  const main = useRef(null);
  const progress = useScrollProgress(main);
  return <main ref={main} style={{ height: "300vh" }}>
    <div style={{ position: "fixed", inset: 0 }}><PixelField shapes={shapes} count={2500} progress={progress} pointer={false} /></div>
  </main>;
}`);
  npm(`install --no-audit --no-fund --no-package-lock next@${NEXT_VERSION} react@19 react-dom@19 ${tarballs}`, app);

  const next = join(app, "node_modules/next/dist/bin/next");
  execFileSync(process.execPath, [next, "build"], { cwd: app, env, stdio: "inherit" });

  const port = await freePort();
  server = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", String(port)], { cwd: app, env, stdio: "ignore" });
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(process.env.CI ? ["--no-sandbox"] : [])]
  });
  const page = await browser.newPage({ viewport: { width: 600, height: 400 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(`http://127.0.0.1:${port}/`);
      break;
    } catch (error) {
      if (attempt === 40) throw error;
      await new Promise((done) => setTimeout(done, 250));
    }
  }
  const center = async () => {
    await page.waitForTimeout(2000);
    const image = (await page.locator("main canvas").screenshot()).toString("base64");
    return page.evaluate(async (data) => {
      const image = new window.Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.drawImage(image, -image.width / 2, -image.height / 2);
      return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }, image);
  };
  const top = await center();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const bottom = await center();
  if (top[0] < 200 || top[1] > 60) throw new Error(`Expected the first shape in red, got ${top}`);
  if (bottom[1] < 200 || bottom[0] > 60) throw new Error(`Expected the second shape in green, got ${bottom}`);
  const grid = page.locator("#grid");
  if ((await grid.innerText()) !== "Content") throw new Error("The content of the grid is missing");
  const blue = await grid.locator("canvas").evaluate((canvas) => {
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 40 && data[i + 2] > 200) count++;
    return count / (data.length / 4);
  });
  if (blue < 0.3) throw new Error(`Expected a grid with blue cells, got ${(blue * 100).toFixed(1)} % of blue`);
  if (errors.length) throw new Error(errors.join("\n"));
  console.log("Next.js smoke test passed: build, server rendering, hydration and scroll");
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const closed = new Promise((done) => server.once("exit", done));
    server.kill();
    await closed;
  }
  rmSync(app, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
