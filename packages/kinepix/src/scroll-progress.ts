/**
 * How far the page has scrolled through an element: 0 when its top reaches the top of the
 * window, and `end` when its bottom reaches the bottom. Elements shorter than the window go from
 * entering it to leaving it. For a sequence, use the number of steps minus one as `end`.
 */
export function getScrollProgress(element: Element | null | undefined, end = 1): number {
  const box = element?.getBoundingClientRect();
  if (!box) return 0;
  const view = window.innerHeight;
  const share = box.height > view ? -box.top / (box.height - view) : (view - box.top) / (view + box.height);
  return Math.max(0, Math.min(1, share)) * end;
}
