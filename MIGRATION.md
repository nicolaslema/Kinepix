# Migration Guide

Changes that can affect existing code, newest first. Everything here is part of 0.1.0, the first release; it helps if you used the repository before.

## Update: Unreleased — entities and image masks (2026-12-26)

- **`engine.removeEntity(entity)` destroys the entity.** If you add it again later, use `engine.removeEntity(entity, { keep: true })`, and call `entity.onDestroy()` when you no longer need it.
- **Transparent areas of an image mask are always off**, also with `"invert"`, `"luminance"` and `"threshold"`. Opaque images look the same.
- **Images from another origin are requested with CORS.** Without permission from the server they fail when loading, and `onError` says `image failed to load`. Before, they failed later, with `getImageData failed`.
- **`clearColor: null` is transparent** when creating the engine. Use `"black"`, or omit it, for the previous result.
- **An error in a frame stops the engine.** Call `start()` to continue.
- **`@kinepix/react` depends on `kinepix`**, which depends on the other three. With local tarballs, install the five together.
- **`PixelGrid` with `text` is no longer hidden from screen readers.** If the same text is already in the page, use `aria-label=""`.
- **At rest, the engine does not draw.** Entities that do not implement `getRenderVersion` are drawn every frame, as before. Call `engine.redraw()` if you draw on the same canvas on your own. If you extend `PixelGridEffect` and draw something else in `render`, return `null` from `getRenderVersion` while it moves.

## Update: Unreleased — renamed to Kinepix (2026-12-22)

| Before | Now |
|---|---|
| `pixel-engine` | `kinepix` |
| `@pixel-engine/core`, `/effects`, `/react` | `@kinepix/core`, `/effects`, `/react` |
| `PixelEngine` | `Engine` |
| `PixelEngineOptions`, `PixelEngineLoopOptions`, `PixelEngineRendererFactory` | `EngineOptions`, `EngineLoopOptions`, `EngineRendererFactory` |
| `usePixelEngine` | `useEngine` |
| `UsePixelEngineOptions`, `UsePixelEngineResult` | `UseEngineOptions`, `UseEngineResult` |
| `data-pixel-engine-debug-hud` | `data-kinepix-debug-hud` |

`PixelGridEffect`, `PixelGridCanvas`, `PixelCanvas`, `PixelCard`, `PixelSurface` and `usePixelGridEffect` keep their names. There are no aliases: the old packages were never published. Older entries in this guide keep the old names.

## Update: Unreleased — one React component, `PixelGrid` (2026-12-22)

The previous components and hooks of `@kinepix/react` were never published, so there are no aliases.

| Before | Now |
|---|---|
| `PixelGridCanvas`, `PixelCard`, `PixelSurface` | `PixelGrid`. The content goes inside |
| `usePixelGridEffect` | `usePixelGrid` |
| `PixelCanvas`, `useEngine` | `Engine` directly, or `engine` in the `ref` of `PixelGrid` |
| `width`, `height`, `fitMode`, `resizeMode` | Nothing: it follows the CSS size of its container |
| `gridConfig={{ hoverEffects, rippleEffects }}`, `influenceOptions` | `hover`, `magnetic`, `ripple` |
| `gridConfig={{ effects: { waveWobble: { enabled: true } } }}` | `waveWobble` |
| `gridConfig={{ organicNoise, organicNoises }}` | `noise`, with an object or a list |
| `gridConfig={{ canvasBackground }}`, `clearColor` | `background`. Transparent by default, it was black |
| `mask={{ type: "text" }}`, `mask={{ type: "image" }}` | `text`, `image`. They fit the canvas by default |
| `mask={{ type: "hybrid", items, steps }}` | `sequence={[{ text }, { image }]}` |
| `themeSync`, `statePreset` | `theme`, `state` |
| `scrollReactive`, `sectionTransition` | `scrollRipples`, `appear` |
| `debugHud`, `ssrPlaceholder` | `debug`; a CSS background in `style` |
| `rippleTrigger="pointerdown"` | `ripple={{ trigger: "press" }}` |
| `respectReducedMotion={false}` | `reducedMotion="never"` |
| `devicePixelRatio` | `maxPixelRatio`, 2 by default |
| `overlayPointerEvents` | Nothing: the pointer is followed over the content |
| `ref.getGrid()`, `triggerRipple`, `playMaskTimeline` | `ref.effect`, `ripple`, `play` |
| `loadPixelConfigFromJson` | Spread the JSON: `<PixelGrid {...config} />`. Invalid values are reported in the console |
| `createPixelPreset`, `mergePixelOptions` | `resolvePixelGridOptions` |

## Update: Unreleased — sizes and options are checked (2026-12-22)

- `new Engine`, `Engine.resize`, `new PixelGridEffect` and `PixelGridEffect.resize` throw if a size is not a finite number. `Engine` also rejects negative sizes; `0` is valid.
- Colors that a canvas cannot draw, including `var(--name)`, are ignored with a warning. Read the variable with `getComputedStyle` and pass its value.
- Custom influences without `getVersion` keep the grid computing on every frame, as before.

## Update: Unreleased — `expandEase` no longer depends on `quality` (2026-12-22)

- `expandEase` is now defined per 1/60 s. `quality="medium"` looks the same, `low` reaches its target faster and `high` slower, all in the same time. If you tuned `expandEase` for `low` or `high`, check it again.

## Update: Unreleased — loop pauses offscreen, and catch-up updates are capped (2026-12-22)

- React hooks and components stop the loop while the canvas is outside the viewport. Pass `pauseOffscreen={false}` if your simulation must keep running unseen.
- The default `maxUpdatesPerFrame` is now 3 for every quality profile (was 120/240/360), and time that does not fit is dropped. On devices that cannot keep up, animations run slower instead of stalling. Set `loop.maxUpdatesPerFrame` to change the cap.

## Update: Unreleased — `useDebugHudOverlay` now returns a portal node instead of `void` (2026-07-30)

- `useDebugHudOverlay(params)` (`@pixel-engine/react`) previously returned `void` and mounted the debug HUD `<div>` itself via `document.body.appendChild(...)`. It now returns `ReactNode | null` — a React portal (`createPortal(..., document.body)`) — and does **not** append anything to the DOM on its own. The caller is responsible for rendering the returned value somewhere in its own JSX tree.
- Reason: the previous imperative DOM manipulation didn't participate in Strict Mode/Concurrent rendering, wasn't inspectable in React DevTools, and risked colliding with other code appending directly to `document.body`. `createPortal` is React's documented pattern for exactly this case (content that needs to escape its container and float over the page). This also let the HUD gain `role="status" aria-live="polite"` as a normal DOM attribute on a JSX element instead of imperative `setAttribute` calls.
- Impact: `PixelGridCanvas` (and therefore `PixelCard`/`PixelSurface`) already renders the returned node internally — no change needed for consumers who only use `debugHud` via those components. Only affects code that calls `useDebugHudOverlay(...)` directly.
- Migration: if you called the hook directly for its side effect, render its return value instead:

```tsx
// before
useDebugHudOverlay({ canvasRef, gridRef, engine, options: debugHud });

// after
const hud = useDebugHudOverlay({ canvasRef, gridRef, engine, options: debugHud });
return (
  <>
    <canvas ref={canvasRef} />
    {hud}
  </>
);
```

## Update: Unreleased — `PaletteCycleScope` renamed to `PostEffectScope` (2026-07-30)

- `PaletteCycleScope` (values unchanged: `"all" | "activeOnly"`) is renamed to `PostEffectScope`.
- Reason: this type is used by `paletteCycle.scope` and `dissolve.scope`, and now also `shockwaveBurst.scope` (newly added — see `CHANGELOG.md`) — `PaletteCycleScope` was a misleadingly specific name for what is really a shared post-effect concept.
- Migration: if you imported `PaletteCycleScope` directly from `@pixel-engine/effects` for typing purposes, import `PostEffectScope` instead. No change needed if you only used it structurally (e.g. `scope: "activeOnly"` string literals in config objects).

## Update: Unreleased — `BreathingOptions.shape` removed (2026-07-30)

- `breathing.shape` is removed from `BreathingOptions` (and `ResolvedPixelGridConfig`).
- Reason: it was resolved into the config but read by zero consumers (`breathing-system.ts` only ever used `radius`/`radiusY` via `computeHoverFalloff`, which has no shape parameter at all). Its type, `HoverShape`, has been circle-only since the v1.0.20 hover simplification, so the field carried no information even when set. Same class of cleanup as the `hoverEffects.radiusY`/`shape` removal below.
- Migration: if you were setting `breathing.shape`, remove it — it had no effect. `breathing.radiusY` is unaffected and still controls breathing's independent elliptical falloff.

## Update: Unreleased — `PixelCell` removed from `@pixel-engine/effects` (2026-07-28)

- `PixelCell` (previously exported from `@pixel-engine/effects`, one class instance per grid cell) has been removed. Cell storage was rewritten as `PixelCellBuffer`, a structure-of-arrays layout (parallel typed arrays instead of one heap object per cell), for update/render performance at high cell counts. `PixelCellBuffer` is **not** exported — it is internal runtime detail, same as everything else under `entities/pixel-grid/internal/`.
- Reason: `PixelCell` had zero known consumers outside the package itself (confirmed via a full repo grep before removing it) — it was reachable from the public API but not part of any documented usage pattern. `PixelGridEffect`'s only debug-facing method, `getDebugSnapshot()`, already returned a plain summary object, never a `PixelCell`.
- Migration: if you were importing `PixelCell` directly from `@pixel-engine/effects` for typing purposes, there is no drop-in replacement — construct grid state through `PixelGridEffect`/`PixelGridCanvas` as normal; nothing about the public config or component API changed. No other consumer-facing behavior changed (`visual-baseline.test.ts`'s snapshot passed unmodified through this rewrite, confirming identical runtime output).

## Update: Unreleased — dead `grid/` module removed from `@pixel-engine/core` (2026-07-28)

- `@pixel-engine/core` no longer exports `GridBuilder`, `PixelBuffer`, or `BufferUtils`.
- Reason: this was dead code. It defined an alternate typed-array (structure-of-arrays) grid data structure that was never wired into `PixelGridEffect` or any other runtime path — it was only exercised by its own unit tests, and its field layout didn't actually match what the effects layer needed (confirmed during the unrelated `PixelCellBuffer` rewrite above, which needed a different set of fields).
- Migration: if you imported any of these three names directly from `@pixel-engine/core`, there is no replacement — they were unused by the rest of the engine and had no effect on `PixelGridEffect` behavior either way.

## Update: Unreleased — `performance.quality` renamed to `performance.detail` (2026-07-27)

- `PixelGridConfig.performance.quality` is renamed to `PixelGridConfig.performance.detail` (same values: `"low" | "medium" | "high"`). The exported type `PixelGridQualityLevel` is renamed to `PixelGridDetailLevel`.
- Reason: `PixelGridConfig.performance.quality` (grid render/culling detail) and `PixelEngineOptions.quality` (core engine loop tuning) shared a name and value union but controlled unrelated subsystems, which was a common source of confusion. The engine-level `quality` is unchanged.

Migration:

```ts
// before
gridConfig: {
  performance: { quality: "low" }
}

// after
gridConfig: {
  performance: { detail: "low" }
}
```

- Removed the runtime-only `hoverEffects.radiusY`/`hoverEffects.shape` legacy-detection warnings. These fields were already removed from the public type in v1.0.20 (see below); the defensive `console.warn` shim for untyped/JS callers still passing them has now been removed as well. Passing them is simply a no-op (ignored), not an error.
- No other public API changes. Mask id generation/resolution behavior is unchanged for typical usage (see `API.md`'s "Mask id resolution order" note); an internal duplicate-id bug that could silently disable an auto-derived mask timeline for hybrid `texts[]`/`images[]` input with more than one unlabeled mask of the same type was fixed — no consumer action needed.

---

Older changes, from when the project was called Pixel Engine: see [its guide](Docs/history/MIGRATION-pixel-engine.md).
