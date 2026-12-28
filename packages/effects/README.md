# @kinepix/effects

**[Website](https://kinepix-landing.vercel.app)** · [Playground](https://kinepix-landing.vercel.app/playground) · [Components](https://kinepix-landing.vercel.app/components) · [Wiki](https://kinepix-landing.vercel.app/wiki/choosing)

`PixelGridEffect`: an interactive grid of pixels, without React. It reacts to the pointer, sends ripples, draws texts and images, and turns one into another.

**For a grid in a page, [`kinepix`](../kinepix/README.md) is simpler**, or [`@kinepix/react`](../react/README.md) in React: they take care of the size, the pointer and the WebGL2 drawing. Use this package to combine the grid with your own engine and entities.

## Install

```bash
npm install @kinepix/effects @kinepix/core
```

## Example

```ts
import { Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";

const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const engine = new Engine({ canvas, width: 800, height: 400 });

const grid = new PixelGridEffect(
  engine, 800, 400,
  {
    colors: ["#5fe0e0", "#2f97b5", "#ff9452"],
    gap: 8,
    expandEase: 0.08,
    breathSpeed: 1,
    textMask: { text: "HELLO", fit: 0.8 },
    initialMask: "text",
    hoverEffects: { mode: "reactive", displace: 14 },
    organicNoise: { enabled: true, strength: 0.3 }
  },
  { hover: true, ripple: true, organic: true }
);

engine.addEntity(grid);
engine.start();
canvas.addEventListener("click", (event) => grid.triggerRipple(event.offsetX, event.offsetY));
```

## Good to know

- **Live changes:** `grid.setOptions(config)` and `grid.resize(width, height)` keep the cells, the ripples and the sequence.
- **WebGL2:** `grid.setDrawer(createGridDrawer())`, from [`@kinepix/gpu`](../gpu/README.md), draws the same picture much faster with a graphics card. Canvas 2D takes over where it does not pay off.
- **Invalid options** are reported in the console and replaced by their default.
- **Images** from another origin need CORS headers.

Every option is in [`API.md`](../../API.md#options-of-the-grid).

## License

MIT
