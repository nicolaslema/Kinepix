import { describe, expect, it, vi } from "vitest";
import { IRenderer } from "@kinepix/core";
import { PixelGridEffect } from "./PixelGridEffect";
import { PixelGridDrawer, PixelGridDrawFrame } from "./pixel-grid/drawer";

const setup = () => {
  const fillRect = vi.fn();
  const context = { fillRect } as unknown as CanvasRenderingContext2D;
  const renderer = { getContext: () => context } as unknown as IRenderer;
  const engine = { mouse: { x: 50, y: 50, inside: true, down: false } };
  const effect = new PixelGridEffect(engine, 100, 100, { colors: ["#111111"], gap: 10, expandEase: 1, breathSpeed: 1 });
  effect.update(16);
  const frames: PixelGridDrawFrame[] = [];
  const drawer = {
    draw: vi.fn<PixelGridDrawer["draw"]>((_context, _cells, frame) => {
      frames.push({ ...frame });
      return true;
    }),
    dispose: vi.fn()
  };
  return { engine, effect, renderer, context, fillRect, drawer, frames };
};

describe("PixelGridEffect.setDrawer", () => {
  it("draws with the drawer in place of Canvas 2D, and goes back with null", () => {
    const { effect, renderer, context, fillRect, drawer, frames } = setup();
    effect.setDrawer(drawer);
    effect.render(renderer, 0.25);
    expect(drawer.draw.mock.calls[0][0]).toBe(context);
    expect(drawer.draw.mock.calls[0][1][0].count).toBe(100);
    expect(frames[0]).toMatchObject({ alpha: 0.25, minSize: 0.75 });
    expect(fillRect).not.toHaveBeenCalled();

    effect.setDrawer(null);
    effect.render(renderer);
    expect(drawer.dispose).toHaveBeenCalledTimes(1);
    expect(fillRect).toHaveBeenCalled();
  });

  it("uses Canvas 2D in the same frame when the drawer cannot draw", () => {
    const { effect, renderer, fillRect, drawer } = setup();
    drawer.draw.mockReturnValue(false);
    effect.setDrawer(drawer);
    effect.render(renderer);
    expect(fillRect).toHaveBeenCalled();
  });

  it("changes the version only with the cells", () => {
    const { engine, effect, renderer, drawer, frames } = setup();
    effect.setDrawer(drawer);
    for (let i = 0; i < 5; i++) effect.update(16);
    effect.render(renderer, 0.1);
    effect.update(16); // at rest
    effect.render(renderer, 0.2);
    engine.mouse.x = 20;
    effect.update(16);
    effect.render(renderer, 0.3);
    effect.resize(200, 100);
    effect.render(renderer, 0.4);
    const [a, b, c, d] = frames.map(({ version }) => version);
    expect(b).toBe(a);
    expect(new Set([b, c, d]).size).toBe(3);
  });

  it("disposes the drawer with the effect, and keeps it if it is set again", () => {
    const { effect, drawer } = setup();
    effect.setDrawer(drawer);
    effect.setDrawer(drawer);
    expect(drawer.dispose).not.toHaveBeenCalled();
    effect.onDestroy();
    expect(drawer.dispose).toHaveBeenCalledTimes(1);
  });

  it("turns the classic hover off when the pointer is not inside", () => {
    const { engine, effect } = setup();
    expect(effect.getDebugSnapshot().activeCells).toBeGreaterThan(0);
    engine.mouse.inside = false;
    effect.update(16);
    expect(effect.getDebugSnapshot().activeCells).toBe(0);
  });
});
