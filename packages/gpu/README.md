# @kinepix/gpu

**[Website](https://kinepix-landing.vercel.app)** · [Playground](https://kinepix-landing.vercel.app/playground) · [Components](https://kinepix-landing.vercel.app/components) · [Wiki](https://kinepix-landing.vercel.app/wiki/choosing)

A field of pixels that travel between shapes, simulated and drawn on the GPU with WebGL2. The same pixels form a landscape, a title, a 3D object or your own image, and your code decides the progress: scroll, a timer or an animation library.

No production dependencies. React is optional.

## Install

```bash
npm install @kinepix/gpu
```

## Minimal example

```ts
import { createPixelField, imageShape, textShape } from "@kinepix/gpu";

const canvas = document.querySelector("canvas")!; // its size is set with CSS

const title = textShape({
  lines: ["HELLO"],
  fontFamily: "system-ui, sans-serif",
  colors: {
    edge: [255, 246, 230],
    top: [95, 224, 224],
    bottom: [47, 151, 181],
    side: [255, 148, 82],
    sideFar: [217, 98, 63]
  }
});
const photo = imageShape({ src: "/photo.webp" });

const field = createPixelField({ canvas, shapes: [title, photo], background: "#15183f" });
field.start();

// 0 is the first shape, 1 the second one, and 0.5 is halfway
field.setProgress(1);
```

Call `field.resize(width, height)` when the size of the canvas changes, and `field.destroy()` when you are done. The React component does both.

## React

```tsx
"use client";
import { useRef } from "react";
import { textShape, type Rgb } from "@kinepix/gpu";
import { PixelField, useScrollProgress } from "@kinepix/gpu/react";

const word = (text: string, color: Rgb) =>
  textShape({
    lines: [text],
    fontFamily: "sans-serif",
    colors: { edge: [255, 255, 255], top: color, bottom: color, side: [90, 90, 120], sideFar: [60, 60, 90] }
  });

// Outside the component: shapes are compared by identity
const shapes = [word("ONE", [95, 224, 224]), word("TWO", [255, 148, 82])];

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const progress = useScrollProgress(section, shapes.length - 1);
  return (
    <section ref={section} style={{ height: "300vh" }}>
      <div style={{ position: "sticky", top: 0, height: "100vh" }}>
        <PixelField shapes={shapes} progress={progress} fallback={<img src="/poster.webp" alt="" />} />
      </div>
    </section>
  );
}
```

- `progress` accepts a number, or a function or ref that is read on every frame without rendering React.
- Changing `shapes`, `count`, `progress` or a callback updates the same field. Changing `background`, `maxPixelRatio`, `reducedMotion` or `adaptive` creates a new one.
- `pointer` and `pulseOnPress` (both `true` by default) turn off the reaction to the pointer and to presses.
- `ref` gives access to the field, for example to call `pulse`.
- `usePixelField(options)` returns `{ canvasRef, field, error }` if you want to render the canvas yourself.
- Shapes are functions, so in Next.js App Router create them in a file with `"use client"`.

## Scroll

`useScrollProgress(ref, end)` goes from 0, when the top of the element reaches the top of the window, to `end`, when its bottom reaches the bottom. It is continuous and works in both directions. Without React, compute the number yourself:

```ts
addEventListener("scroll", () => {
  const range = document.documentElement.scrollHeight - innerHeight;
  field.setProgress((scrollY / range) * (shapes.length - 1));
}, { passive: true });
```

Shapes stay still near whole numbers, from 0.88 to 1.12 for example, so there is time to see each one.

## Shapes

| Function | Use |
|---|---|
| `textShape` | Extruded text. Waits for its web font and adapts to the canvas. |
| `imageShape` | An image with its own colors. Transparent areas are left empty. Other origins need CORS headers. |
| `voxelShape` | A solid defined by a function that returns the color at a point, or `null`. |
| `fieldShape` | A surface, such as a sea or a terrain, sampled on a regular grid. |
| `shapeFromFunction` | Anything else, adding points one by one. |

Coordinates: `y` goes from -1 to 1, `x` from `-aspect` to `aspect`, and a higher `z` is closer. Colors are `[r, g, b]` from 0 to 255.

```ts
import { fieldShape, voxelShape } from "@kinepix/gpu";

const ball = voxelShape({
  sample: (x, y, z) => (Math.hypot(x, y, z) < 0.8 ? [255, 148, 82] : null)
});

const sea = fieldShape({
  motion: { waves: true },
  sample: ({ u, v, du }, { aspect }) => ({
    x: (u * 2 - 1) * aspect * 1.5,
    y: -0.4,
    z: 1 - v * 4,
    size: du * aspect * 2,
    color: [47, 151, 181]
  })
});
```

`motion` sets how a shape moves: `tilt` (response to the pointer), `spin`, `pitch`, `waves` and `breathe`. Points without a place are hidden; `textShape`, `imageShape` and `voxelShape` accept `rest` to use them, for example with `builder.fillWithStars(colors)`.

For big shapes, pass a generator function to `shapeFromFunction` and `yield` now and then: the field builds shapes in short turns, so that the page keeps responding.

## Options

| Option | Default | |
|---|---|---|
| `count` | `80000` | Number of pixels. |
| `progress` | `0` | Progress to start at. |
| `background` | `"#000000"` | Hexadecimal color, also used for the fog. |
| `maxPixelRatio` | `2` | Upper limit for `devicePixelRatio`. |
| `adaptive` | `true` | Lowers `count` in steps when the frame rate stays low. |
| `reducedMotion` | `"auto"` | `"auto"`, `"always"` or `"never"`. |
| `onQualityChange` | | Receives the new count when `adaptive` changes it. |
| `onError` | | A shape failed to load or build, or the context could not be recovered. |

Methods: `setProgress`, `setPointer`, `pulse`, `setShapes`, `setCount`, `resize`, `start`, `stop`, `destroy` and `getStats`.

## Performance

- JavaScript only sends a few numbers per frame; the cost is on the GPU and depends on `count`, the size of the pixels and the size of the canvas.
- Start with 30,000 pixels on phones and 80,000 on computers, and measure on your target devices with `getStats()`.
- Building shapes takes CPU time when creating the field, changing `count` or changing the aspect of the canvas. Create it before it is visible if you can.
- The loop pauses while the page is hidden or the canvas is out of view.
- Browsers limit how many WebGL contexts a page can have. Prefer one field with several shapes to several fields.

## Accessibility

- The React canvas is decorative by default (`aria-hidden`) and does not block clicks on the content behind or over it. Keep real text in HTML; use `aria-label` if the canvas itself has meaning.
- With `prefers-reduced-motion`, there is no spin, wave movement, pointer reaction or pulse, and each change of progress shows the closest finished shape right away.

## Fallback

`createPixelField` throws if WebGL2 is not available, so you can show something else:

```ts
try {
  createPixelField({ canvas, shapes }).start();
} catch {
  canvas.replaceWith(poster);
}
```

In React, use `fallback`. If an image fails later, `onError` is called and the previous shape stays. A lost graphics context is recovered automatically.

## Drawing a `PixelGridEffect` with WebGL2

```ts
import { createGridDrawer } from "@kinepix/gpu";

effect.setDrawer(createGridDrawer());
```

All the effects, masks and sequences work the same, because only the drawing changes. On a 1920 x 1080 canvas with 57,600 cells, drawing went from about 28 ms to 0.4 ms (Chrome, RTX 5080).

- Canvas 2D takes over by itself when there is no WebGL2 or graphics card, while the context is lost, and when WebGL2 would not pay off: grids under 1500 cells (`minCells`), or browsers where copying the result is slow, like Firefox with few cells in view.
- `drawer.getBackend()` tells what drew the last frame.
- Every grid of the page shares one graphics context, so there is no limit on how many you use.
- The effect frees the drawer when it is destroyed. `effect.setDrawer(null)` goes back to Canvas 2D.
- A grid that is rotated or mirrored with the canvas transform is drawn with Canvas 2D.

## `PixelField` or `PixelGridEffect`?

| | `PixelField` (`@kinepix/gpu`) | `PixelGridEffect` (`@kinepix/effects`, `@kinepix/react`) |
|---|---|---|
| Pixels | Travel in 3D from one shape to another | Stay in a grid and change size, color and offset |
| Drawing | WebGL2 | Canvas 2D, or WebGL2 with `createGridDrawer` |
| Good for | Heroes, scroll stories, one main scene | Cards, buttons, light backgrounds, several per page |
| Progress | Controlled by you, in both directions | Timeline with its own duration |
| Without WebGL2 | Needs a fallback | Works |
