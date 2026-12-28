# @kinepix/react

**[Website](https://kinepix-landing.vercel.app)** · [Playground](https://kinepix-landing.vercel.app/playground) · [Components](https://kinepix-landing.vercel.app/components) · [Wiki](https://kinepix-landing.vercel.app/wiki/choosing)

An interactive grid of pixels for React. One component, `PixelGrid`, and one hook, `usePixelGrid`.

## Install

```bash
npm install @kinepix/react
```

React 18 or 19. It works with Next.js App Router: the package already has `"use client"`.

## Minimal example

```tsx
import { PixelGrid } from "@kinepix/react";

export function Hero() {
  return (
    <PixelGrid preset="card-soft" text="HELLO" style={{ height: 420 }}>
      <button>Your content goes inside</button>
    </PixelGrid>
  );
}
```

It fills its container and follows its size. Give a height to it or to the container.

## Options

Features take `true`, `false`, or an object with their values: `ripple={{ speed: 0.4 }}`, `waveWobble`, `breathing={false}`. `hover` and `ripple` are on by default. Everything else is off, unless the `preset` turns it on.

| Group | Props |
|---|---|
| Look | `preset`, `theme`, `state`, `colors`, `background`, `gap`, `legibleText`, `expandEase`, `breathSpeed` |
| Content | `text`, `image`, `sequence`, `children` |
| Interaction | `hover`, `magnetic`, `ripple`, `pointer` |
| Ambient | `breathing`, `noise`, `depth` |
| Effects | `paletteCycle`, `chromaticBreathing`, `dissolve`, `waveWobble`, `scanLineReveal`, `shockwaveBurst`, `glitchRgbSplit`, `magneticTrail`, `gravityFallApart`, `constellationConnect`, `cursorSpotlight` |
| Page | `scrollRipples`, `appear` |
| System | `reducedMotion`, `drawing`, `quality`, `maxPixelRatio`, `performance`, `debug` |
| Events | `onRipple`, `onError` |

- Every option is documented in its type, with its default. [`API.md`](../../API.md#options-of-the-grid) lists them all.
- When options disagree, the most specific one wins: `preset` < `theme` < your props < `state`.
- Changing a prop updates the same grid: sizes, ripples and the sequence carry on. Only `quality` creates a new one. Inline objects are fine.
- Drawing uses WebGL2 when it pays off and Canvas 2D otherwise.

## With the scroll

```tsx
import { useRef } from "react";
import { PixelGrid, getScrollProgress } from "@kinepix/react";

const steps = [{ text: "ONE", transition: "travel" as const }, { text: "TWO" }, { text: "THREE" }];

export function Story() {
  const section = useRef<HTMLElement>(null);
  return (
    <section ref={section} style={{ height: "300vh" }}>
      <div style={{ position: "sticky", top: 0, height: "100vh" }}>
        <PixelGrid sequence={{ steps, progress: () => getScrollProgress(section.current, steps.length - 1) }} />
      </div>
    </section>
  );
}
```

`progress` is read on every frame, without rendering React. `onStep` tells when another step is reached, and `ref.current.goTo(2)` goes to one.

## Effects of your own

```tsx
import { PixelGrid, defineEffect } from "@kinepix/react";

const lean = defineEffect({
  name: "lean",
  defaults: { pixels: 6 },
  create: ({ options }) => ({
    apply(cells) {
      for (let i = 0; i < cells.count; i++) cells.offsetX[i] += (cells.y[i] / 100) * options.pixels;
    },
    isIdle: () => true
  })
});

export const Leaning = ({ pixels }: { pixels: number }) => <PixelGrid text="HELLO" effects={[lean({ pixels })]} />;
```

Define the effect outside of the component. The [guide of `kinepix`](../kinepix/README.md#effects-of-your-own) explains what it can change.

## Ref

```tsx
import { useRef } from "react";
import { PixelGrid, type PixelGridHandle } from "@kinepix/react";

export function Controlled() {
  const grid = useRef<PixelGridHandle>(null);
  return (
    <>
      <PixelGrid ref={grid} sequence={[{ text: "ONE" }, { image: "/logo.png", transition: "dissolve" }]} />
      <button onClick={() => grid.current?.ripple([40, 40])}>Ripple</button>
      <button onClick={() => grid.current?.pause()}>Pause</button>
    </>
  );
}
```

`ripple(point?)`, `play()`, `pause()`, `restart()`, `getStep()`, `start()`, `stop()`, `getStats()`, and `effect` and `engine` for everything else.

## Your own canvas

```tsx
import { usePixelGrid } from "@kinepix/react";

export function Custom() {
  const { canvasRef, error } = usePixelGrid({ text: "HELLO", noise: true });
  return error ? <p>HELLO</p> : <canvas ref={canvasRef} style={{ width: "100%", height: 300 }} />;
}
```

## Without React

`resolvePixelGridOptions(options)` gives the `config` and `influenceOptions` that `PixelGridEffect` takes.

The [wiki](https://kinepix-landing.vercel.app/wiki/choosing) explains how each part works, in English and Spanish.
