# kinepix

[`@kinepix/core`](../core/README.md) and [`@kinepix/effects`](../effects/README.md) in a single package: an interactive grid of pixels for the web, without React.

> **Not yet published to npm.** See [Local Usage](../../README.md#local-usage-before-publishing).

```bash
npm install kinepix
```

```ts
import { Engine, PixelGridEffect } from "kinepix";

const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const engine = new Engine({ canvas, width: 800, height: 400 });
engine.addEntity(new PixelGridEffect(engine, 800, 400, {
  colors: ["#5fe0e0", "#2f97b5", "#ff9452"], gap: 8, expandEase: 0.08, breathSpeed: 1
}));
engine.start();
```

It has no code of its own, so it can be mixed with the separate packages. In React, use [`@kinepix/react`](../react/README.md). For pixels that travel between shapes, [`@kinepix/gpu`](../gpu/README.md).

## License

MIT
