import { useEffect, type RefObject } from "react";
import type { PixelGridHandle } from "./handle";
import type { ScrollRipplesOptions, Toggle } from "./types";

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/** Sends ripples while anything that contains the canvas scrolls: the page or an inner container. */
export function useScrollRipples(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  grid: PixelGridHandle | null,
  options: Toggle<ScrollRipplesOptions> | undefined
): void {
  const enabled = Boolean(options);
  const {
    intensity = 1, direction = "both", edge = "leading", cooldownMs = 90, maxRipples = 3
  } = typeof options === "object" ? options : {};

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !grid || !canvas) return undefined;
    let lastTop = canvas.getBoundingClientRect().top;
    let lastTime = performance.now();
    let lastRipples = -Infinity;

    const onScroll = (event: Event): void => {
      if (event.target instanceof Node && !event.target.contains(canvas)) return;
      const box = canvas.getBoundingClientRect();
      const now = performance.now();
      // How much the canvas itself moved, whoever scrolled
      const moved = lastTop - box.top;
      const speed = Math.abs(moved) / Math.max(1, now - lastTime);
      lastTop = box.top;
      lastTime = now;
      const goesDown = moved > 0;
      if (Math.abs(moved) < 0.5 || (direction !== "both" && (direction === "down") !== goesDown)) return;
      if (now - lastRipples < cooldownMs) return;
      const force = clamp(speed * 16 * clamp(intensity, 0, 4), 0, 1);
      if (force < 0.01) return;
      lastRipples = now;

      const { width, height } = box;
      const y = edge === "center" ? height / 2 : (edge === "leading") === goesDown ? height : 0;
      const count = Math.max(1, Math.round(1 + force * (maxRipples - 1)));
      const spread = width * 0.18 * force;
      for (let i = 0; i < count; i++) {
        grid.ripple([width / 2 + (count === 1 ? 0 : (i / (count - 1) - 0.5) * 2 * spread), y]);
      }
    };
    // Scroll events do not bubble, but they can be captured from the window
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, [canvasRef, grid, enabled, intensity, direction, edge, cooldownMs, maxRipples]);
}
