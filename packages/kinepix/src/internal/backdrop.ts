export interface Backdrop {
  canvas: HTMLCanvasElement;
  remove(): void;
}

/**
 * Adds a canvas that fills an element behind its content. A negative `z-index` puts it there, and
 * `isolation` keeps it over the element's own background, so the content needs no changes.
 */
export function addBackdrop(container: HTMLElement): Backdrop {
  const { position, isolation } = container.style;
  // Empty while the element is not in the page
  if (["static", ""].includes(getComputedStyle(container).position) && !position) container.style.position = "relative";
  container.style.isolation = "isolate";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "absolute", inset: "0", zIndex: "-1", display: "block", width: "100%", height: "100%",
    borderRadius: "inherit", pointerEvents: "none"
  });
  container.prepend(canvas);
  return {
    canvas,
    remove() {
      canvas.remove();
      Object.assign(container.style, { position, isolation });
    }
  };
}
