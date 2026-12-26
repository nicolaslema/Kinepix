// Opens every scene and sweeps every option of the playground in Chrome, looking for errors and
// blank canvases. Usage: npm run test:playground [-- --shots=<dir>] [-- --software] [-- --browser=firefox|webkit]
// --software draws without the graphics card, like CI does.
// --browser opens the scenes in another engine, without the sweeps. Install it first, with
// `npx playwright-core install firefox webkit`. WebKit is close to Safari, but it is not Safari.
/* global document */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, firefox, webkit } from "playwright-core";
import { PNG } from "pngjs";
import { createServer } from "vite";

const shots = process.argv.find((arg) => arg.startsWith("--shots="))?.slice(8);
if (shots) await mkdir(shots, { recursive: true });
const vite = await createServer({ configFile: "playground/vite.config.ts", logLevel: "error", server: { port: 0, open: false } });
await vite.listen();
const url = `http://localhost:${vite.httpServer.address().port}/`;
const software = process.argv.includes("--software");
const other = { firefox, webkit }[process.argv.find((arg) => arg.startsWith("--browser="))?.slice(10)];
/** A browser per task: pages of the same site would share a single process. */
// Firefox does not offer WebGL2 without a graphics card unless it is told to
const launch = () => other ? other.launch({ firefoxUserPrefs: { "webgl.force-enabled": true } }) : chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: [...(software ? ["--use-angle=swiftshader"] : []), "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(process.env.CI ? ["--no-sandbox"] : [])]
});
const started = Date.now();
const failures = [];
let checks = 0;
const fail = (where, what) => {
  failures.push(`${where}: ${what}`);
  console.log(`FAIL  ${where}: ${what}`);
  // Shows it in the summary of the run on GitHub, without opening the log
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Playground::${where}: ${what}`.replace(/\r?\n/g, " "));
};

async function open(browser, engine) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(30_000);
  let where = "start";
  page.on("pageerror", (error) => fail(where, error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/favicon|Failed to load resource/.test(message.text())) fail(where, message.text().slice(0, 300));
  });
  await page.goto(url);
  if (engine === "field") await page.getByRole("button", { name: "GPU field" }).click();
  await page.locator(".stage canvas").first().waitFor();
  return { page, at: (next) => { where = next; checks++; } };
}

/** Number of distinct colors, to tell a drawing from an empty canvas. */
const colors = (buffer) => {
  const { data } = PNG.sync.read(buffer);
  const seen = new Set();
  for (let i = 0; i < data.length; i += 16) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  return seen.size;
};

/** Without WebGL2 there is no field to look at, but its place must say so. */
async function fieldWithoutWebGL2(browser) {
  const page = await browser.newPage();
  await page.goto(url);
  const missing = await page.evaluate(() => !document.createElement("canvas").getContext("webgl2"));
  if (missing) {
    checks++;
    await page.getByRole("button", { name: "GPU field" }).click();
    const shown = await page.getByText("This browser does not have WebGL2.").first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
    if (!shown) fail("field without WebGL2", "the message is missing");
    const note = "This browser has no WebGL2 here: the scenes of the field were not opened, only their message.";
    console.log(process.env.GITHUB_ACTIONS ? `::warning title=Playground::${note}` : `NOTE  ${note}`);
  }
  await page.close();
  return missing;
}

async function scenes(browser, engine) {
  if (engine === "field" && (await fieldWithoutWebGL2(browser))) return;
  const { page, at } = await open(browser, engine);
  const buttons = page.locator(".scenes li > button:first-child");
  for (let i = 0; i < (await buttons.count()); i++) {
    const name = (await buttons.nth(i).textContent()).trim();
    at(`${engine} scene "${name}"`);
    await buttons.nth(i).click();
    await page.waitForTimeout(900);
    const stage = page.locator(".stage").first();
    const box = await stage.boundingBox();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, { steps: 4 });
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(700);
    const picture = await stage.screenshot(shots ? { path: join(shots, `${engine}-${i}.png`) } : {});
    if (colors(picture) < 4) fail(`${engine} scene "${name}"`, "the canvas looks empty");
    // On a slow computer the field lowers its pixels and says so, which is not a problem
    const warnings = await page.locator(".log li:not(.is-info)").allTextContents();
    if (warnings.length) fail(`${engine} scene "${name}"`, warnings.join(" | "));
  }
  await page.close();
}

/** Each worker sweeps its share of the options, so the whole run stays short. */
async function sweeps(browser, engine, worker, workers) {
  const { page, at } = await open(browser, engine);
  await page.getByRole("button", { name: "Sweep", exact: true }).click();
  const select = page.locator(".sheet-head select");
  const paths = await select.locator("option").evaluateAll((options) => options.map((option) => option.value));
  for (let i = worker; i < paths.length; i += workers) {
    at(`${engine} sweep ${paths[i]}`);
    await select.selectOption(paths[i]);
    await page.waitForTimeout(engine === "grid" ? 250 : 500);
    const tiles = await page.locator(".tiles .stage").evaluateAll((stages) => stages.map((stage) => Boolean(stage.querySelector("canvas"))));
    if (tiles.length < 2 || tiles.includes(false)) fail(`${engine} sweep ${paths[i]}`, `tiles without canvas: ${JSON.stringify(tiles)}`);
  }
  await page.close();
}

async function views(browser) {
  const { page, at } = await open(browser, "grid");
  at("options outside the plain canvas");
  const setMode = (path, value) => page.locator(`[data-path="${path}"] select`).selectOption(value);
  for (const frame of ["card", "page", "full"]) {
    await setMode("stage.frame", frame);
    await page.waitForTimeout(400);
  }
  await setMode("stage.api", "vanilla");
  await page.waitForTimeout(500);
  if (colors(await page.locator(".stage").screenshot()) < 4) fail("without React", "the canvas looks empty");

  const stage = page.locator(".stage").first();
  const gap = page.locator('[data-path="grid.gap"] input[type=number]');
  for (const api of ["vanilla", "react"]) {
    at(`live options: ${api}`);
    await setMode("stage.api", api);
    await page.waitForTimeout(600);
    await stage.locator("canvas").evaluate((canvas) => { canvas.dataset.same = "yes"; });
    const cells = page.locator(".status div", { hasText: "Cells" }).locator("dd");
    const initial = { gap: await gap.inputValue(), picture: await stage.screenshot(), cells: await cells.textContent() };
    await gap.fill("24");
    const changed = await cells.filter({ hasNotText: initial.cells }).waitFor({ timeout: 10_000 }).then(() => true, () => false);
    await page.waitForTimeout(900);
    const after = await stage.screenshot();
    if (colors(after) < 4 || initial.picture.equals(after)) fail(`live options: ${api}`, "the new gap is not drawn");
    if (!changed) fail(`live options: ${api}`, "the number of cells did not change");
    if ((await stage.locator("canvas").getAttribute("data-same")) !== "yes") fail(`live options: ${api}`, "the canvas was created again");
    await gap.fill(initial.gap);
  }

  at("drawing backends");
  await page.locator(".scenes li > button:first-child", { hasText: "Dense grid" }).click();
  const backend = page.locator(".status div", { hasText: "Drawing" }).locator("dd");
  await setMode("stage.drawer", "canvas2d");
  await backend.filter({ hasText: "Canvas 2D" }).waitFor();
  if (colors(await stage.screenshot()) < 4) fail("drawing backends", "Canvas 2D looks empty");
  await setMode("stage.drawer", "auto");
  // Without a graphics card the automatic mode stays on Canvas 2D
  if (!other) await backend.filter({ hasText: software || process.env.CI ? "Canvas 2D" : "WebGL2" }).waitFor();
  await page.waitForTimeout(300);
  if (colors(await stage.screenshot()) < 4) fail("drawing backends", "WebGL2 looks empty");

  at("compare");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.locator('[data-path="grid.gap"] input[type=number]').fill("30");
  await page.waitForTimeout(600);
  const [a, b] = await Promise.all([0, 1].map((i) => page.locator(".compare .stage").nth(i).screenshot()));
  if (a.equals(b)) fail("compare", "both sides look the same after changing one");

  at("code");
  await page.getByRole("button", { name: "View code" }).click();
  if (!(await page.locator(".code textarea").inputValue()).includes("gap={30}")) fail("code", "the changed option is missing");
  await page.getByRole("button", { name: "Close" }).click();

  at("link");
  await page.waitForTimeout(400);
  const link = page.url();
  const copy = await browser.newPage();
  await copy.goto(link);
  await copy.locator(".compare").waitFor();
  await copy.close();

  at("page scroll");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator(".tabs button", { hasText: "Content" }).click();
  await setMode("mask.kind", "sequence");
  const extra = await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight);
  if (extra > 0) fail("page scroll", `the page is ${extra} px taller than the window`);

  at("narrow screen");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) fail("narrow screen", `the page is ${overflow} px wider than the screen`);
  await page.close();
}

const tasks = other ? [(browser) => scenes(browser, "grid"), (browser) => scenes(browser, "field"), views] : [
  (browser) => scenes(browser, "grid"),
  (browser) => sweeps(browser, "grid", 0, 2),
  (browser) => sweeps(browser, "grid", 1, 2),
  (browser) => scenes(browser, "field"),
  (browser) => sweeps(browser, "field", 0, 1),
  views
];

async function work() {
  for (let task = tasks.shift(); task; task = tasks.shift()) {
    const browser = await launch();
    try {
      await task(browser);
    } catch (error) {
      fail("the test stopped", error.message);
    } finally {
      await browser.close();
    }
  }
}

try {
  // Drawing without a graphics card already uses every core
  await Promise.all(Array.from({ length: software || process.env.CI ? 1 : 3 }, work));
  console.log(`${checks} checks, ${failures.length} failures, ${Math.round((Date.now() - started) / 1000)} s`);
  if (failures.length) process.exitCode = 1;
} finally {
  await vite.close();
}
