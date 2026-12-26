import type { Vec2 } from "../types";

interface PointerState {
  x: number;
  y: number;
  isDown: boolean;
}

// On the window: the canvas is usually behind the content and must not block it
function listen(listeners: Array<[EventTarget, string, (event: never) => void]>): () => void {
  for (const [target, type, listener] of listeners) target.addEventListener(type, listener as EventListener, { passive: true });
  return () => {
    for (const [target, type, listener] of listeners) target.removeEventListener(type, listener as EventListener);
  };
}

function locate(canvas: HTMLCanvasElement, event: MouseEvent): Vec2 | null {
  const box = canvas.getBoundingClientRect();
  const [x, y] = [event.clientX - box.left, event.clientY - box.top];
  return x >= 0 && y >= 0 && x <= box.width && y <= box.height ? [x, y] : null;
}

/** Tells where the pointer is over the canvas, or null outside. Returns how to stop. */
export function followPointer(canvas: HTMLCanvasElement, tell: (pointer: PointerState | null) => void): () => void {
  let isDown = false;
  const follow = (event: PointerEvent): void => {
    const point = locate(canvas, event);
    if (!point) isDown = false;
    tell(point && { x: point[0], y: point[1], isDown });
  };
  const leave = (): void => {
    isDown = false;
    tell(null);
  };
  const press = (event: PointerEvent): void => {
    isDown = true;
    follow(event);
  };
  const release = (event: PointerEvent): void => {
    isDown = false;
    if (event.pointerType === "mouse") follow(event);
    else leave(); // a finger that is lifted is no longer there
  };
  const stop = listen([
    [window, "pointermove", follow], [window, "pointerdown", press], [window, "pointerup", release],
    [window, "pointercancel", leave], [document.documentElement, "pointerleave", leave]
  ]);
  return () => {
    stop();
    leave();
  };
}

/** Tells each click, or each press, over the canvas. Returns how to stop. */
export function onTrigger(canvas: HTMLCanvasElement, trigger: "click" | "press", tell: (point: Vec2) => void): () => void {
  return listen([[window, trigger === "press" ? "pointerdown" : "click", (event: MouseEvent) => {
    const point = locate(canvas, event);
    if (point) tell(point);
  }]]);
}
