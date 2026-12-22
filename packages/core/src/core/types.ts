import { IRenderer } from "../renderers/IRenderer";

export type QualityLevel = "low" | "medium" | "high";

export interface EngineRendererFactory {
  (canvas: HTMLCanvasElement): IRenderer;
}

export interface EngineLoopOptions {
  fixedTimeStep?: number;
  maxDelta?: number;
  maxUpdatesPerFrame?: number;
}

export interface EngineOptions {
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  // Runtime scheduling profile used to derive loop defaults.
  quality?: QualityLevel;
  // Explicit loop tuning overrides quality defaults.
  loop?: EngineLoopOptions;
  clearColor?: string | null;
  devicePixelRatio?: number;
  rendererFactory?: EngineRendererFactory;
}
