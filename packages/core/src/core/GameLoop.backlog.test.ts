import { afterEach, describe, expect, it, vi } from "vitest";
import { GameLoop } from "./GameLoop";

describe("GameLoop backlog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("drops the backlog once maxUpdatesPerFrame is reached", () => {
    let tick: FrameRequestCallback = () => {};
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      tick = cb;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.spyOn(performance, "now").mockReturnValue(0);
    const update = vi.fn();
    const loop = new GameLoop(update, { fixedTimeStep: 10, maxDelta: 250, maxUpdatesPerFrame: 3 });

    loop.start();
    tick(200);
    expect(update).toHaveBeenCalledTimes(3);

    tick(210);
    expect(update).toHaveBeenCalledTimes(4);
    loop.stop();
    vi.restoreAllMocks();
  });
});
