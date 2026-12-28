# @kinepix/core

**[Website](https://kinepix-landing.vercel.app)** · [Playground](https://kinepix-landing.vercel.app/playground) · [Components](https://kinepix-landing.vercel.app/components) · [Wiki](https://kinepix-landing.vercel.app/wiki/choosing)

The engine behind [Kinepix](../../README.md): a fixed-step loop, a scene, a Canvas 2D renderer, a camera and the pointer. No dependencies, about 5 KB.

Use it to draw your own entities, or to combine them with [`@kinepix/effects`](../effects/README.md). For a grid in a page, start with [`kinepix`](../kinepix/README.md), or [`@kinepix/react`](../react/README.md) in React.

## Install

```bash
npm install @kinepix/core
```

## Example

```ts
import { Engine, Entity, type IRenderer } from "@kinepix/core";

class Ball extends Entity {
  private x = 0;

  update(delta: number): void {
    this.x = (this.x + delta * 0.1) % 400;
  }

  render(renderer: IRenderer): void {
    const context = renderer.getContext();
    context.fillStyle = "tomato";
    context.fillRect(this.x, 100, 20, 20);
  }
}

const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const engine = new Engine({ canvas, width: 400, height: 220, clearColor: null });
const ball = new Ball();
engine.addEntity(ball);
engine.start();

// Later
engine.removeEntity(ball); // also destroys it; { keep: true } to add it again
engine.destroy();
```

## Good to know

- **Fixed step:** `update` always gets the same `delta`. `render` gets `alpha`, from 0 to 1, to draw between two steps.
- **Order:** `engine.getScheduler()` runs your own tasks before, between and after the entities.
- **Rest:** implement `getRenderVersion` in an entity that can be still, and the engine will not draw frames that would look the same.
- **Errors:** an error in a frame stops the engine and reaches the browser. `start()` continues.
- **Size:** `engine.resize(width, height, devicePixelRatio)`, and then `redraw()` to avoid a blank frame.

More in [`API.md`](../../API.md).

## License

MIT
