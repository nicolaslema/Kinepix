import { describe, expect, it, vi } from "vitest";
import { Camera2D } from "./Camera2D";

describe("Camera2D", () => {
  it("composes with the renderer transform instead of replacing the DPR scale", () => {
    const ctx = { transform: vi.fn(), setTransform: vi.fn() };
    const camera = new Camera2D();
    camera.zoom = 2;
    camera.x = 5;
    camera.y = 3;

    camera.apply(ctx as unknown as CanvasRenderingContext2D);

    expect(ctx.setTransform).not.toHaveBeenCalled();
    expect(ctx.transform).toHaveBeenCalledWith(2, 0, 0, 2, -10, -6);
  });
});
