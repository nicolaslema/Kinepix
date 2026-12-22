import { useEffect, type RefObject } from "react";
import type { PixelGridHandle } from "./handle";
import type { AppearOptions, Toggle } from "./types";

const THRESHOLDS = [0, 0.15, 0.35, 0.55, 0.75, 1];

/** Changes the opacity and position of the canvas as it enters the screen. */
export function useAppear(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  grid: PixelGridHandle | null,
  options: Toggle<AppearOptions> | undefined,
  reducedMotion: boolean
): void {
  const enabled = Boolean(options);
  const {
    style = "fade", distance = 24, once = false, ripple = true, play = true, pause = false
  } = typeof options === "object" ? options : {};

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !grid || !canvas || typeof IntersectionObserver === "undefined") return undefined;
    const show = (progress: number): void => {
      canvas.style.opacity = String(0.15 + progress * 0.85);
      if (reducedMotion || style === "fade") return;
      canvas.style.transform = style === "lift"
        ? `translateY(${Math.round((1 - progress) * distance)}px)`
        : `scale(${(1 - (1 - progress) * Math.min(0.12, Math.max(0.02, distance / 420))).toFixed(4)})`;
    };
    let inside = false;
    canvas.style.transition = reducedMotion ? "" : "opacity 160ms linear, transform 160ms linear";
    show(0);

    const observer = new IntersectionObserver((entries) => {
      const { isIntersecting, intersectionRatio, intersectionRect, rootBounds } = entries[entries.length - 1];
      // A canvas taller than the screen counts as complete when it fills it
      const filled = rootBounds?.height ? intersectionRect.height / rootBounds.height : 0;
      const progress = isIntersecting ? Math.min(1, Math.max(intersectionRatio, filled)) : 0;
      show(progress);
      if (isIntersecting === inside) return;
      inside = isIntersecting;
      if (!inside) {
        if (pause) grid.pause();
        return;
      }
      if (ripple) grid.ripple();
      if (play) grid.play();
      if (once) {
        show(1);
        observer.disconnect();
      }
    }, { threshold: THRESHOLDS });
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      canvas.style.opacity = canvas.style.transform = canvas.style.transition = "";
    };
  }, [canvasRef, grid, enabled, style, distance, once, ripple, play, pause, reducedMotion]);
}
