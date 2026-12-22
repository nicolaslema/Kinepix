import { useCallback, type RefObject } from "react";

/**
 * Progress of the scroll through an element, from 0 when its top reaches the top of the
 * window to `end` when its bottom reaches the bottom. Elements shorter than the window go
 * from entering it to leaving it. Returns a stable function to pass as `progress`: it follows
 * the scroll in both directions without rendering React.
 *
 * Use `shapes.length - 1` as `end` to go through every shape.
 */
export function useScrollProgress(ref: RefObject<Element | null>, end = 1): () => number {
  return useCallback(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return 0;
    const view = window.innerHeight;
    const share =
      box.height > view ? -box.top / (box.height - view) : (view - box.top) / (view + box.height);
    return Math.max(0, Math.min(1, share)) * end;
  }, [ref, end]);
}
