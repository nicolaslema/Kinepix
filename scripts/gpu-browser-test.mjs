// Checks of @kinepix/gpu that need a real browser. Usage: npm run test:gpu
/* global window, document */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4z8DwHwQBEPgD/U6VwW8AAAAASUVORK5CYII=",
  "base64"
); // one red pixel and one green pixel
const html = `<!DOCTYPE html><style>body{margin:0}canvas{display:block;width:400px;height:300px}</style><script type="module">
import * as gpu from "/gpu.mjs"; window.gpu = gpu;</script>`;
const serve = (cors) => new Promise((done) => {
  const server = createServer(async (req, res) => {
    const headers = cors ? { "access-control-allow-origin": "*" } : {};
    if (req.url === "/") res.writeHead(200, { "content-type": "text/html" }).end(html);
    else if (req.url === "/gpu.mjs") {
      res.writeHead(200, { "content-type": "text/javascript" }).end(await readFile("packages/gpu/dist/index.mjs"));
    } else if (req.url === "/image.png") res.writeHead(200, { "content-type": "image/png", ...headers }).end(png);
    else res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1", () => done(server));
});
const [main, withCors, withoutCors] = await Promise.all([serve(false), serve(true), serve(false)]);
const url = (server, path = "/") => `http://127.0.0.1:${server.address().port}${path}`;

/** Runs in the page before each test. */
function helpers() {
  window.wait = (ms) => new Promise((done) => setTimeout(done, ms));
  window.addCanvas = () => document.body.appendChild(document.createElement("canvas"));
  window.square = (x, color) => window.gpu.shapeFromFunction((builder, { count }) => {
    const side = Math.floor(Math.sqrt(count));
    for (let i = 0; i < side * side; i++) {
      builder.add(x + (((i % side) + 0.5) / side - 0.5) * 0.4, ((Math.floor(i / side) + 0.5) / side - 0.5) * 0.4, 0, 0.6 / side, color);
    }
  });
  /** Color at a point of the field, right after drawing a frame. */
  window.colorAt = (field, canvas, x, y) => {
    const { gl, draw } = field[Symbol.for("@kinepix/gpu/internals")];
    draw();
    const pixel = new Uint8Array(4);
    const aspect = canvas.width / canvas.height;
    gl.readPixels(((x / aspect + 1) / 2) * canvas.width, ((y + 1) / 2) * canvas.height, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return [...pixel.slice(0, 3)];
  };
}

/** Runs in the page before each test: a grid of cells, and its drawing with fillRect to compare. */
function gridHelpers() {
  window.makeCells = (columns, rows, gap, css = ["#ff0000", "#00ff00", "#0000ff"]) => {
    const count = columns * rows;
    const array = (value) => Float32Array.from({ length: count }, (_, i) => value(i));
    return {
      count, gap,
      x: array((i) => Math.floor(i / rows) * gap), y: array((i) => (i % rows) * gap),
      size: array((i) => gap * (0.4 + (i % 7) / 12)), previousSize: array((i) => gap * (0.3 + (i % 5) / 9)),
      offsetX: array((i) => (i % 3) * 0.7), previousOffsetX: array(() => 0),
      offsetY: array((i) => (i % 4) * -0.6), previousOffsetY: array(() => 0.2),
      opacity: array((i) => 0.4 + (i % 6) / 10), previousOpacity: array(() => 1),
      color: Uint32Array.from({ length: count }, (_, i) => i % css.length), colors: { css }
    };
  };
  window.frame = { alpha: 0.4, minSize: 0.5, version: 1 };
  window.context2d = (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d", { willReadFrequently: true });
  };
  window.fillCells = (context, cells, { alpha, minSize }) => {
    const mix = (a, b, i) => a[i] + (b[i] - a[i]) * alpha;
    context.save();
    for (let i = 0; i < cells.count; i++) {
      const size = mix(cells.previousSize, cells.size, i);
      if (size <= minSize) continue;
      context.globalAlpha = mix(cells.previousOpacity, cells.opacity, i);
      context.fillStyle = cells.colors.css[cells.color[i]];
      context.fillRect(
        cells.x[i] + mix(cells.previousOffsetX, cells.offsetX, i) + (cells.gap - size) / 2,
        cells.y[i] + mix(cells.previousOffsetY, cells.offsetY, i) + (cells.gap - size) / 2, size, size
      );
    }
    context.restore();
  };
  window.largestDifference = (a, b) => {
    const [first, second] = [a, b].map((context) => context.getImageData(0, 0, context.canvas.width, context.canvas.height).data);
    let largest = 0;
    // As seen over black, because the color of an almost transparent pixel is not precise
    for (let i = 0; i < first.length; i += 4) {
      for (let c = 0; c < 3; c++) largest = Math.max(largest, Math.abs(first[i + c] * first[i + 3] - second[i + c] * second[i + 3]) / 255);
      largest = Math.max(largest, Math.abs(first[i + 3] - second[i + 3]));
    }
    return largest;
  };
  window.internals = (drawer) => drawer[Symbol.for("@kinepix/gpu/internals")];
  window.createDrawer = (options) => window.gpu.createGridDrawer({ software: true, minCells: 0, ...options });
}

const RED = [255, 0, 0];
const near = (actual, expected, message) =>
  assert(actual.every((v, i) => Math.abs(v - expected[i]) <= 40), `${message}: got ${actual}, expected ${expected}`);

const tests = {
  "grid: same drawing as fillRect, over other content, with a camera, and with any CSS color": async (page) => {
    const differences = await page.evaluate(() => {
      const setups = {
        plain: () => {},
        content: (context) => { context.fillStyle = "#805020"; context.fillRect(10, 10, 90, 60); },
        camera: (context) => context.setTransform(1.5, 0, 0, 1.5, -40, 25),
        stretched: (context) => context.setTransform(2, 0, 0, 1.25, 0, 0)
      };
      const css = ["rgba(255, 0, 0, 0.5)", "hsl(200 80% 50%)", "oklch(70% 0.15 140)", "white", "transparent"];
      return Object.entries(setups).map(([name, setup]) => {
        const cells = window.makeCells(30, 20, 8, css);
        const drawer = window.createDrawer();
        const [a, b] = [0, 1].map(() => window.context2d(300, 200));
        for (const context of [a, b]) setup(context);
        window.fillCells(a, cells, window.frame);
        if (!drawer.draw(b, [cells], window.frame)) return [name, "not drawn"];
        drawer.dispose();
        return [name, window.largestDifference(a, b)];
      });
    });
    for (const [name, difference] of differences) assert(difference <= 8, `${name}: ${difference}`);
  },
  "grid: 40 grids of different sizes share one context, and free it at the end": async (page) => {
    const result = await page.evaluate(async () => {
      const grids = Array.from({ length: 40 }, (_, i) => {
        const cells = window.makeCells(10 + i, 12, 6 + (i % 5));
        const [a, b] = [0, 1].map(() => window.context2d(60 + i * 9, 120 - i));
        return { cells, a, b, drawer: window.createDrawer() };
      });
      let largest = 0;
      for (let round = 0; round < 3; round++) {
        for (const { cells, a, b, drawer } of grids) {
          cells.size.fill(3 + round);
          const frame = { ...window.frame, version: round + 1 };
          for (const context of [a, b]) context.clearRect(0, 0, 999, 999);
          window.fillCells(a, cells, frame);
          if (!drawer.draw(b, [cells], frame)) return "not drawn";
          largest = Math.max(largest, window.largestDifference(a, b));
        }
      }
      const surfaces = new Set(grids.map(({ drawer }) => window.internals(drawer)));
      const [{ gl }] = surfaces;
      for (const { drawer } of grids) { drawer.dispose(); drawer.dispose(); }
      await window.wait(1300);
      // A disposed drawer can be used again
      const again = grids[0].drawer.draw(grids[0].b, [grids[0].cells], window.frame);
      return { largest, surfaces: surfaces.size, freed: gl.isContextLost(), again };
    });
    assert(result.largest <= 8, `difference ${result.largest}`);
    assert.deepEqual({ ...result, largest: 0 }, { largest: 0, surfaces: 1, freed: true, again: true });
  },
  "grid: Canvas 2D takes over while the context is lost, and WebGL2 comes back": async (page) => {
    const result = await page.evaluate(async () => {
      const cells = window.makeCells(20, 20, 8);
      const [a, b] = [0, 1].map(() => window.context2d(160, 160));
      const drawer = window.createDrawer();
      const before = drawer.draw(b, [cells], window.frame);
      const extension = window.internals(drawer).gl.getExtension("WEBGL_lose_context");
      extension.loseContext();
      const sameTurn = drawer.draw(b, [cells], window.frame);
      await window.wait(50);
      const lost = [drawer.draw(b, [cells], window.frame), drawer.getBackend()];
      extension.restoreContext();
      await window.wait(200);
      b.clearRect(0, 0, 999, 999);
      const after = drawer.draw(b, [cells], window.frame);
      window.fillCells(a, cells, window.frame);
      return { before, sameTurn, lost, after, matches: window.largestDifference(a, b) <= 8 };
    });
    assert.deepEqual(result, { before: true, sameTurn: false, lost: [false, "canvas2d"], after: true, matches: true });
  },
  "grid: leaves to Canvas 2D what it cannot draw": async (page) => {
    const result = await page.evaluate(() => {
      const cells = window.makeCells(20, 20, 8);
      const draw = (setup, options, target = cells) => {
        const context = window.context2d(160, 160);
        setup(context);
        return window.createDrawer(options).draw(context, [target], window.frame);
      };
      return {
        rotated: draw((context) => context.rotate(0.3)),
        mirrored: draw((context) => context.scale(-1, 1)),
        empty: draw((context) => { context.canvas.width = 0; }),
        few: draw(() => {}, { minCells: 1000 }),
        huge: draw((context) => context.scale(500, 500)),
        normal: draw(() => {})
      };
    });
    assert.deepEqual(result, { rotated: false, mirrored: false, empty: false, few: false, huge: false, normal: true });
  },
  "grid: sends new cells, colors and grids, and nothing when the version is the same": async (page) => {
    const result = await page.evaluate(() => {
      const [a, b] = [0, 1].map(() => window.context2d(160, 160));
      const drawer = window.createDrawer();
      let cells = window.makeCells(20, 20, 8);
      drawer.draw(b, [cells], window.frame);
      const { gl } = window.internals(drawer);
      let sent = 0;
      const original = gl.bufferSubData;
      gl.bufferSubData = function (...args) { sent++; return original.apply(this, args); };
      const matches = (version) => {
        for (const context of [a, b]) context.clearRect(0, 0, 999, 999);
        window.fillCells(a, cells, { ...window.frame, version });
        drawer.draw(b, [cells], { ...window.frame, version });
        return window.largestDifference(a, b) <= 8;
      };
      const same = matches(1);
      const idle = sent;
      cells.size.fill(5);
      const moved = matches(2);
      cells.colors.css.push("#ffffff"); // a longer palette
      cells.color.fill(3);
      const recolored = matches(3);
      cells.colors.css = ["#ffff00", "#00ffff", "#ff00ff", "#808080"]; // another one, just as long
      const replaced = matches(3);
      cells = window.makeCells(12, 30, 5);
      const rebuilt = matches(3);
      return { same, idle, moved, recolored, replaced, rebuilt };
    });
    assert.deepEqual(result, { same: true, idle: 0, moved: true, recolored: true, replaced: true, rebuilt: true });
  },
  "50 instances leave no active contexts": async (page) => {
    const lost = await page.evaluate(async () => {
      const contexts = [];
      for (let i = 0; i < 50; i++) {
        const canvas = window.addCanvas();
        const field = window.gpu.createPixelField({ canvas, count: 500, shapes: [window.square(0, [255, 0, 0])] });
        contexts.push(canvas.getContext("webgl2"));
        field.start();
        canvas.remove();
        field.destroy();
        field.destroy();
      }
      await window.wait(300);
      return contexts.filter((gl) => gl.isContextLost()).length;
    });
    assert.equal(lost, 50);
  },
  "a canvas can be used again, right away or later": async (page) => {
    const colors = await page.evaluate(async () => {
      const canvas = window.addCanvas();
      const create = () => {
        const field = window.gpu.createPixelField({ canvas, count: 900, shapes: [window.square(0, [255, 0, 0])], reducedMotion: "always" });
        field.start();
        return field;
      };
      const result = [];
      create().destroy();
      let field = create();
      await window.wait(200);
      result.push(window.colorAt(field, canvas, 0, 0));
      field.destroy();
      await window.wait(200);
      field = create();
      await window.wait(400);
      result.push(window.colorAt(field, canvas, 0, 0));
      canvas.remove();
      field.destroy();
      document.body.append(canvas);
      field = create(); // before the browser reports the loss
      await window.wait(400);
      result.push(window.colorAt(field, canvas, 0, 0));
      field.destroy();
      return result;
    });
    colors.forEach((color, i) => near(color, RED, `use ${i + 2}`));
  },
  "recovers from a lost context": async (page) => {
    const result = await page.evaluate(async () => {
      const canvas = window.addCanvas();
      const errors = [];
      const field = window.gpu.createPixelField({ canvas, count: 900, shapes: [window.square(0, [255, 0, 0])], onError: (e) => errors.push(e.message) });
      field.start();
      await window.wait(200);
      const gl = canvas.getContext("webgl2");
      const extension = gl.getExtension("WEBGL_lose_context");
      extension.loseContext();
      await window.wait(100);
      field.setProgress(0.5);
      field.resize(400, 200);
      field.setCount(1600);
      await window.wait(100);
      extension.restoreContext();
      await window.wait(1500);
      const color = window.colorAt(field, canvas, 0, 0);
      field.destroy();
      return { color, errors, error: gl.getError() };
    });
    near(result.color, RED, "after restoring");
    assert.deepEqual(result.errors, []);
  },
  "reduced motion goes straight to the final shape": async (page) => {
    const [first, second, ignored] = await page.evaluate(async () => {
      const canvas = window.addCanvas();
      const field = window.gpu.createPixelField({
        canvas, count: 900, reducedMotion: "always",
        shapes: [window.square(-0.8, [255, 0, 0]), window.square(0.8, [0, 255, 0])]
      });
      field.start();
      const frame = () => new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(done)));
      await frame();
      const a = window.colorAt(field, canvas, -0.8, 0);
      field.setProgress(0.6);
      field.setPointer([360, 150]);
      field.pulse([360, 150]);
      await frame();
      const b = window.colorAt(field, canvas, 0.8, 0);
      const c = window.colorAt(field, canvas, -0.8, 0);
      field.destroy();
      return [a, b, c];
    });
    near(first, RED, "first shape");
    near(second, [0, 255, 0], "second shape");
    near(ignored, [0, 0, 0], "place left empty");
  },
  "setShapes and setCount keep the pixels where they are": async (page) => {
    const moved = await page.evaluate(async () => {
      const canvas = window.addCanvas();
      const field = window.gpu.createPixelField({ canvas, count: 900, shapes: [window.square(-0.8, [255, 0, 0])], reducedMotion: "never" });
      const { step } = field[Symbol.for("@kinepix/gpu/internals")];
      for (let i = 0; i < 200; i++) step(0.016);
      const before = window.colorAt(field, canvas, -0.8, 0);
      field.setCount(1600);
      await window.wait(200);
      const resized = window.colorAt(field, canvas, -0.8, 0);
      field.setShapes([window.square(0.8, [255, 0, 0])]);
      await window.wait(200);
      const swapped = window.colorAt(field, canvas, -0.8, 0);
      for (let i = 0; i < 200; i++) step(0.016);
      const after = window.colorAt(field, canvas, 0.8, 0);
      field.destroy();
      return { before, resized, swapped, after };
    });
    for (const [name, color] of Object.entries(moved)) near(color, RED, name);
  },
  "images keep their colors, and errors keep the previous shape": async (page) => {
    const result = await page.evaluate(async ([good, blocked]) => {
      const canvas = window.addCanvas();
      const errors = [];
      const field = window.gpu.createPixelField({
        canvas, count: 900, reducedMotion: "always", onError: (e) => errors.push(e.message),
        shapes: [window.gpu.imageShape({ src: good, motion: {} })]
      });
      field.start();
      await window.wait(500);
      const left = window.colorAt(field, canvas, -0.8, 0);
      const right = window.colorAt(field, canvas, 0.8, 0);
      field.setShapes([window.gpu.imageShape({ src: blocked })]);
      await window.wait(400);
      field.setShapes([window.gpu.imageShape({ src: "/missing.png" })]);
      await window.wait(400);
      const kept = window.colorAt(field, canvas, -0.8, 0);
      field.destroy();
      return { left, right, kept, errors };
    }, [url(withCors, "/image.png"), url(withoutCors, "/image.png")]);
    near(result.left, RED, "left half");
    near(result.right, [0, 255, 0], "right half");
    near(result.kept, RED, "after the errors");
    assert.equal(result.errors.length, 2);
  },
  "text waits for its font and fits any canvas": async (page) => {
    const result = await page.evaluate(() => {
      const c = [255, 0, 0];
      const colors = { edge: c, top: c, bottom: c, side: c, sideFar: c };
      const bounds = (lines, aspect) => {
        const { positions } = window.gpu.textShape({ lines, fontFamily: "sans-serif", colors })
          .build({ count: 20000, aspect, random: Math.random });
        let x = 0;
        let y = 0;
        for (let i = 0; i < positions.length; i += 4) {
          if (positions[i + 3] === 0) continue;
          x = Math.max(x, Math.abs(positions[i]));
          y = Math.max(y, Math.abs(positions[i + 1]));
        }
        return { x, y, aspect };
      };
      return [bounds(["HI"], 2), bounds(["HELLO WORLD"], 0.5), bounds(["A", "B", "C", "D", "E"], 2)];
    });
    for (const { x, y, aspect } of result) assert(x > 0 && x <= aspect && y > 0 && y <= 1, JSON.stringify({ x, y, aspect }));
  }
};

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }),
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...(process.env.CI ? ["--no-sandbox"] : [])]
});
try {
  for (const [name, test] of Object.entries(tests)) {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const problems = [];
    page.on("pageerror", (e) => problems.push(e.message));
    // The blit message comes from Chrome itself with software rendering, see scripts/parity.mjs
    page.on("console", (m) => { if (/WebGL|GL_INVALID/.test(m.text()) && !/ReadPixels|CONTEXT_LOST|glBlitFramebuffer: Blit feedback loop/.test(m.text())) problems.push(m.text()); });
    try {
      await page.goto(url(main));
      await page.waitForFunction(() => window.gpu);
      await page.evaluate(helpers);
      await page.evaluate(gridHelpers);
      await test(page);
      assert.deepEqual(problems, []);
      console.log(`OK    ${name}`);
    } catch (error) {
      process.exitCode = 1;
      console.log(`FAIL  ${name}\n      ${error.message}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  for (const server of [main, withCors, withoutCors]) server.close();
}
