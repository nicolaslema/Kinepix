interface Entry {
  gl: WebGL2RenderingContext;
  /** Kept here because a lost context no longer returns its extensions. */
  loseContext: WEBGL_lose_context | null;
  owner: object | null;
  /** Released by us and ready to be restored. */
  parked: boolean;
}

const entries = new WeakMap<HTMLCanvasElement, Entry>();

/**
 * Gets the WebGL2 context of a canvas for one owner. A canvas always returns the same
 * context, so one that was released before may come back lost: in that case it is being
 * restored and `webglcontextrestored` will follow.
 */
export function acquireContext(canvas: HTMLCanvasElement, owner: object): WebGL2RenderingContext {
  let entry = entries.get(canvas);
  if (entry?.owner) throw new Error("This canvas already has a PixelField. Destroy it first.");
  if (!entry) {
    const gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance"
    });
    if (!gl) throw new Error("PixelField needs WebGL2, which is not available in this browser.");
    entry = { gl, loseContext: gl.getExtension("WEBGL_lose_context"), owner: null, parked: false };
    entries.set(canvas, entry);
  }
  entry.owner = owner;
  if (entry.parked) restore(entry);
  return entry.gl;
}

/**
 * Frees the context, because browsers only allow a few at a time. While the canvas is still
 * in the page it waits a moment: React's StrictMode mounts again on the same canvas.
 */
export function releaseContext(canvas: HTMLCanvasElement, owner: object): void {
  const entry = entries.get(canvas);
  if (!entry || entry.owner !== owner) return;
  entry.owner = null;
  if (canvas.isConnected) setTimeout(() => park(canvas, entry));
  else park(canvas, entry);
}

function park(canvas: HTMLCanvasElement, entry: Entry): void {
  if (entry.owner || !entry.loseContext || entry.gl.isContextLost()) return;
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault(); // otherwise it could never be restored
    entry.parked = true;
    if (entry.owner) setTimeout(() => restore(entry));
  }, { once: true });
  entry.loseContext.loseContext();
}

function restore(entry: Entry): void {
  if (!entry.parked) return;
  entry.parked = false;
  entry.loseContext?.restoreContext();
}
