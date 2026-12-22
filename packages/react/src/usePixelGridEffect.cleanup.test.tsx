import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { usePixelGridEffect } from "./usePixelGridEffect";

it("destroys the previous effect when the grid is recreated, and the last one on unmount", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const engine = { addEntity: vi.fn(), removeEntity: vi.fn(), start: vi.fn(), destroy: vi.fn(), resize: vi.fn() };
  const effects: Array<{ onDestroy: ReturnType<typeof vi.fn> }> = [];
  const createEngine = () => engine as never;
  const createGridEffect = () => {
    const effect = { onDestroy: vi.fn(), triggerRipple: vi.fn(), resize: vi.fn() };
    effects.push(effect);
    return effect as never;
  };
  function Test({ gap }: { gap: number }) {
    const { canvasRef } = usePixelGridEffect({
      width: 100,
      height: 100,
      gridConfig: { colors: ["#fff"], gap, expandEase: 0.1, breathSpeed: 1 },
      createEngine,
      createGridEffect
    });
    return <canvas ref={canvasRef} />;
  }

  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Test gap={6} />));
  act(() => root.render(<Test gap={8} />));
  expect(effects.map((e) => e.onDestroy.mock.calls.length)).toEqual([1, 0]);
  act(() => root.unmount());
  expect(effects.map((e) => e.onDestroy.mock.calls.length)).toEqual([1, 1]);
});
