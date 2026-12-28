# kinepix

**[Website](https://kinepix-landing.vercel.app)** · [Playground](https://kinepix-landing.vercel.app/playground) · [Components](https://kinepix-landing.vercel.app/components) · [Wiki](https://kinepix-landing.vercel.app/wiki/choosing)

An interactive grid of pixels for the web, with one call and no framework. It reacts to the pointer, sends ripples, draws texts and images, and turns one into another.

In React, use [`@kinepix/react`](../react/README.md): it takes the same options as props. For pixels that travel in 3D between shapes, [`@kinepix/gpu`](../gpu/README.md).

## Install

```bash
npm install kinepix
```

## Minimal example

```ts
import { createPixelGrid } from "kinepix";

const card = document.querySelector<HTMLElement>("#card")!;
createPixelGrid(card, { preset: "card-soft", text: "HELLO" });
```

The grid goes behind the content of the element, which keeps working. Give the element a height with CSS. You can also pass a `<canvas>` of your own.

It follows the size of the element, the pointer and the pixel density of the screen, and stops while it is off screen. It draws with WebGL2 when it pays off, and with Canvas 2D otherwise.

## Options

Features take `true`, `false`, or an object with their values: `ripple: { speed: 0.4 }`, `waveWobble: true`, `breathing: false`. `hover` and `ripple` are on by default, and everything else is off.

| Group | Options |
|---|---|
| Look | `preset`, `theme`, `state`, `colors`, `background`, `gap`, `legibleText`, `expandEase`, `breathSpeed` |
| Content | `text`, `image`, `sequence` |
| Interaction | `hover`, `magnetic`, `ripple`, `pointer` |
| Ambient | `breathing`, `noise`, `depth` |
| Effects | `effects`, for [your own](#effects-of-your-own); `paletteCycle`, `chromaticBreathing`, `dissolve`, `waveWobble`, `scanLineReveal`, `shockwaveBurst`, `glitchRgbSplit`, `magneticTrail`, `gravityFallApart`, `constellationConnect`, `cursorSpotlight` |
| Page | `scrollRipples`, `appear` |
| System | `reducedMotion`, `drawing`, `quality`, `maxPixelRatio`, `performance` |
| Accessibility | `label` |
| Events | `onRipple`, `onStep`, `onError` |

Every option is documented in its type, with its default, and [`API.md`](../../API.md#options-of-the-grid) lists them all. To try them, run the playground of the repository: it writes this code for you.

On a phone, a text needs small cells to be read. If the canvas is narrower than 600 pixels, the grid uses a smaller `gap` than yours when its texts need it, down to `4`. `legibleText: false` keeps yours. A text of more than ten letters will not be clear on a phone anyway: split it into the steps of a [sequence](#sequences).

## Change options

```ts
import { createPixelGrid, type PixelGridOptions } from "kinepix";

const options: PixelGridOptions = { text: "HELLO", noise: true };
const grid = createPixelGrid(document.querySelector("canvas")!, options);

grid.setOptions({ ...options, gap: 10 });
```

`setOptions` replaces all the options: what you leave out goes back to its default. The cells, the ripples and the sequence carry on where they were. Only `quality` cannot change.

## Control it

```ts
import { createPixelGrid } from "kinepix";

const grid = createPixelGrid(document.querySelector("canvas")!, {
  sequence: [{ text: "ONE" }, { text: "TWO", transition: "travel" }],
  onError: (error) => console.warn(error.message)
});

grid.ripple([120, 80]); // from a point, in CSS pixels, or from the center without one
grid.pause();           // the sequence; `play` and `restart` continue it
grid.stop();            // everything; `start` continues
grid.getStats();        // cells, ripples, fps and what draws
grid.destroy();         // leaves the page as it was
```

- `createPixelGrid` throws if it cannot start, for example without an element. Later problems, like an image that fails, go to `onError`.
- Call `destroy` when you take the element out of the page.
- Import it anywhere, also on a server, but create the grid in the browser.

## Sequences

```ts
import { createPixelGrid, getScrollProgress } from "kinepix";

const story = document.querySelector("#story");
createPixelGrid(document.querySelector<HTMLElement>("#stage")!, {
  sequence: {
    steps: [{ text: "ONE", transition: "travel" }, { text: "TWO" }, { image: "/logo.png" }],
    progress: () => getScrollProgress(story, 2)
  },
  onStep: (step) => console.log("step", step)
});
```

- On its own, a sequence plays: each step stays for `holdMs` and then turns into the next one.
- With `progress` it follows a position instead, in both directions: `0` is the first step, `1` the second one, and `0.5` is halfway between them. It can be a number, a function or a ref. `getScrollProgress(element, end)` gives the scroll through an element, where `end` is the number of steps minus one.
- `grid.goTo(2)` goes to a step with a transition, and `grid.goTo(2, { animate: false })` at once.
- Steps with both `text` and `image` only blend with `"travel"`. The other transitions cut.

## Accessibility

The canvas says its `text`, or the texts of the `sequence`, to screen readers. Use `label` to say something else, and `label: ""` if it is only decoration or the same text is already in the page. If you pass a canvas of your own that has a `role`, `aria-label` or `aria-hidden`, it is left as it is.

With the reduced motion setting of the system, breathing, ripples, magnetic, jitter and tilt are off.

## Effects of your own

```ts
import { createPixelGrid, defineEffect } from "kinepix";

const sparkle = defineEffect({
  name: "sparkle",
  defaults: { amount: 0.05, color: "#ffffff" },
  create({ options }) {
    let time = 0;
    return {
      update(delta) {
        time += delta;
      },
      apply(cells) {
        for (let i = 0; i < cells.count; i++) {
          if (Math.sin(time * 0.004 + i * 78.2) < 1 - options.amount) continue;
          cells.targetSize[i] = cells.gap * 0.9;
          cells.setColor(i, options.color);
        }
      }
    };
  }
});

createPixelGrid(document.querySelector("canvas")!, { noise: true, effects: [sparkle({ amount: 0.1 })] });
```

`create` runs once per grid: keep the state in its variables. `apply` runs on every frame, and what it changes lasts only that frame.

| In `cells` | |
|---|---|
| `count`, `columns`, `rows`, `gap`, `x`, `y`, `size` | To read. The cell in a column and a row is `column * rows + row` |
| `targetSize` | Size the cell is going to. The grid makes it grow and shrink smoothly. `0` is off |
| `offsetX`, `offsetY` | Displacement, in pixels |
| `opacity` | From 0 to 1 |
| `setColor(index, color)` | Any CSS color |

- They run after the effects of the library, in the order of the list, and look the same with Canvas 2D and WebGL2.
- Define them once, outside of functions that run many times. Then their options can change with `setOptions`, and the effect carries on: read `options` inside `apply`.
- `pointer`, next to `options`, says where the pointer is.
- Add `isIdle: () => true` if the effect only depends on its options, on the pointer and on the grid. It lets the grid rest. Without it, the grid is computed and drawn on every frame.
- With `resize` you can carry over what you keep per cell, and with `applyToTravelers` you can change the pixels in the air of a `"travel"` transition.
- An effect that fails is turned off, and `onError` tells why. The grid goes on.

## Go further

The package also exports everything in [`@kinepix/core`](../core/README.md) and [`@kinepix/effects`](../effects/README.md). `grid.engine` and `grid.effect` give access to them, for example to add your own entities with `grid.engine.addEntity`.

## License

MIT
