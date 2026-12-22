import { IRenderer } from "./IRenderer";

export interface Canvas2DRendererOptions {
  /** Whether `resize` also sets the CSS size of the canvas. False leaves it to the page. Default true. */
  setStyle?: boolean;
}

export class Canvas2DRenderer implements IRenderer {
  private ctx: CanvasRenderingContext2D;

  constructor(
    private canvas: HTMLCanvasElement,
    private readonly options: Canvas2DRendererOptions = {}
  ) {
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error(
        "Canvas 2D is not available: the browser does not support it, or this canvas already has a context of another type, such as WebGL."
      );
    }

    this.ctx = context;
  }

  clear(color: string | null = "black"): void {
    if (color === null || color === "transparent") {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }

    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  resize(width: number, height: number, dpr = 1): void {
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    if (this.options.setStyle ?? true) {
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(dpr, dpr);
  }

  getContext(): CanvasRenderingContext2D {
    return this.ctx;
  }
}
