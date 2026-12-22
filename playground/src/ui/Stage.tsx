import { Component, useCallback, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { Engine as CoreEngine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";
import { createGridDrawer, type GridDrawer, type PixelField as FieldInstance } from "@kinepix/gpu";
import { PixelField } from "@kinepix/gpu/react";
import { PixelGrid, resolvePixelGridOptions, type PixelGridHandle, type PixelGridProps } from "@kinepix/react";
import { buildField, buildGrid, readValue, zoomGrid } from "../model/build";
import { log } from "../model/log";
import { startSeed } from "../model/seed";
import type { Engine, Values } from "../model/schema";

export interface Stats {
  fps: number;
  /** Milliseconds of JavaScript per frame. */
  script: number;
  items: number;
  backend?: "webgl2" | "canvas2d";
  active?: number;
}
export type Probe = RefObject<(() => Stats | null) | null>;

export interface StageProps {
  engine: Engine;
  values: Values;
  probe?: Probe;
  /** Small previews: the same drawing at half size, and always on the plain canvas. */
  compact?: boolean;
}

export function Stage({ engine, values, probe, compact }: StageProps) {
  return (
    <StageBoundary setup={values}>
      {engine === "grid" ? <GridStage key="grid" values={values} probe={probe} compact={compact} /> : <FieldStage key="field" values={values} probe={probe} compact={compact} />}
    </StageBoundary>
  );
}

/** A configuration that fails must not take the controls with it. */
class StageBoundary extends Component<{ children: ReactNode; setup: Values }, { error: string }> {
  override state = { error: "" };
  static getDerivedStateFromError(error: unknown) {
    return { error: String(error) };
  }
  override componentDidCatch(error: unknown) {
    log("error", String(error));
  }
  override componentDidUpdate(previous: { setup: Values }) {
    if (this.state.error && previous.setup !== this.props.setup) this.setState({ error: "" });
  }
  override render() {
    return this.state.error ? <p className="stage-message">Esta configuración falló: {this.state.error}</p> : this.props.children;
  }
}

const PREVIEW_ZOOM = 0.5;

/** Times the JavaScript of a grid, which its own stats do not include. */
function measureScript(effect: PixelGridEffect): { read: () => number; restore: () => void } {
  let [spent, frames] = [0, 0];
  const target = effect as unknown as Record<string, unknown>;
  for (const name of ["update", "render"] as const) {
    const original = effect[name].bind(effect) as (...args: unknown[]) => void;
    target[name] = (...args: unknown[]) => {
      const start = performance.now();
      original(...args);
      spent += performance.now() - start;
      if (name === "render") frames++;
    };
  }
  return {
    read() {
      const average = frames ? spent / frames : 0;
      spent = frames = 0;
      return average;
    },
    restore() {
      delete target.update;
      delete target.render;
    }
  };
}

/** Effects run in order: the grid between these two is created with the same seed as the others. */
function Seed({ children }: { children: ReactNode }) {
  const stop = useRef(() => {});
  return (
    <>
      <OnMount run={() => { stop.current = startSeed(); }} />
      {children}
      <OnMount run={() => stop.current()} />
    </>
  );
}
function OnMount({ run }: { run: () => void }) {
  const latest = useRef(run);
  useEffect(() => latest.current(), []);
  return null;
}

function GridStage({ values, probe, compact }: Omit<StageProps, "engine">) {
  const props = useMemo(() => buildGrid(compact ? zoomGrid(values, PREVIEW_ZOOM) : values), [values, compact]);
  const get = (path: string) => readValue("grid", values, path);
  const frame = compact ? "full" : get("stage.frame");

  const cleanup = useRef(() => {});
  const attach = useCallback((grid: PixelGridHandle | null) => {
    cleanup.current();
    cleanup.current = () => {};
    if (!grid || !probe) return;
    const script = measureScript(grid.effect);
    probe.current = () => {
      const { fps, cells, active, drawing } = grid.getStats();
      return { fps, script: script.read(), items: cells, active, backend: drawing };
    };
    cleanup.current = () => {
      script.restore();
      probe.current = null;
    };
  }, [probe]);
  const onError = useCallback((error: Error) => log("error", error.message), []);

  let content: ReactNode;
  if (get("stage.api") === "vanilla") {
    content = <VanillaGrid props={props} attach={attach} />;
  } else if (frame === "card") {
    content = (
      <div className="site">
        <PixelGrid {...props} ref={attach} onError={onError} style={{ width: "min(420px, 88%)", height: 280, borderRadius: 16 }}>
          <div className="site-card">
            <strong>Plan de agosto</strong>
            <span>El texto y el botón están encima del lienzo.</span>
            <button type="button">Reservar lugar</button>
          </div>
        </PixelGrid>
      </div>
    );
  } else if (frame === "page") {
    content = (
      <div className="site-page">
        <section><h2>Bajá para ver el lienzo</h2></section>
        <div className="site-band"><PixelGrid {...props} ref={attach} onError={onError} /></div>
        <section><h2>Y volvé a subir</h2></section>
      </div>
    );
  } else content = <PixelGrid {...props} ref={attach} onError={onError} />;
  return <div className="stage"><Seed>{content}</Seed></div>;
}

/** The same grid without React: Engine and PixelGridEffect used directly. */
function VanillaGrid({ props, attach }: { props: PixelGridProps; attach: (grid: PixelGridHandle | null) => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const effectRef = useRef<PixelGridEffect | null>(null);
  const drawer = useRef<GridDrawer | null>(null);
  const { quality, drawing = "auto" } = props;
  const setup = useMemo(() => resolvePixelGridOptions(props), [props]);
  const latest = useRef(setup);
  latest.current = setup;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const { clientWidth: width, clientHeight: height } = canvas;
    const engine = new CoreEngine({ canvas, width, height, quality });
    const effect = new PixelGridEffect(engine, width, height, latest.current.config, latest.current.influenceOptions);
    effectRef.current = effect;
    engine.addEntity(effect);
    engine.start();
    attach({
      effect,
      getStats() {
        const { totalCells: cells, activeCells: active, activeRipples: ripples } = effect.getDebugSnapshot();
        return { cells, active, ripples, fps: engine.getFPS(), drawing: drawer.current?.getBackend() ?? "canvas2d" };
      }
    } as PixelGridHandle);
    const ripple = (event: MouseEvent) => effect.triggerRipple(event.offsetX, event.offsetY);
    canvas.addEventListener("click", ripple);
    const parent = canvas.parentElement as HTMLElement;
    const observer = new ResizeObserver(() => {
      effect.resize(parent.clientWidth, parent.clientHeight);
      engine.resize(parent.clientWidth, parent.clientHeight);
      engine.redraw();
    });
    observer.observe(parent);
    return () => {
      attach(null);
      observer.disconnect();
      canvas.removeEventListener("click", ripple);
      engine.destroy();
      effectRef.current = null;
    };
  }, [quality, attach]);

  useEffect(() => {
    drawer.current = drawing === "auto" ? createGridDrawer() : null;
    effectRef.current?.setDrawer(drawer.current);
  }, [quality, drawing]);

  // Everything else changes live, without restarting the grid
  useEffect(() => effectRef.current?.setOptions(setup.config, setup.influenceOptions), [setup]);

  return <canvas ref={ref} style={{ display: "block", width: "100%", height: "100%" }} />;
}

const PREVIEW_PIXELS = 20_000;

function FieldStage({ values, probe, compact }: Omit<StageProps, "engine">) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const latest = useRef(values);
  latest.current = values;
  const options = useMemo(() => buildField(values), [values]);
  const last = options.shapes.length - 1;
  const mode = readValue("field", values, "journey.mode");

  const progress = useCallback(() => {
    const get = (path: string) => readValue("field", latest.current, path);
    if (last === 0) return 0;
    if (get("journey.mode") === "manual") return Number(get("journey.progress")) * last;
    const element = scroller.current;
    if (get("journey.mode") === "scroll" && element) {
      return (element.scrollTop / Math.max(1, element.scrollHeight - element.clientHeight)) * last;
    }
    const position = (performance.now() / 1000 / Number(get("journey.seconds"))) % (2 * last);
    return position <= last ? position : 2 * last - position;
  }, [last]);

  const attach = useCallback((field: FieldInstance | null) => {
    if (!probe) return;
    probe.current = field && (() => {
      const { count, fps, scriptMs } = field.getStats();
      return { fps, script: scriptMs, items: count };
    });
  }, [probe]);

  return (
    <div className="stage" style={{ background: options.background ?? "#000000" }}>
      <PixelField
        {...options}
        ref={attach}
        count={compact ? Math.min(PREVIEW_PIXELS, options.count ?? PREVIEW_PIXELS) : options.count}
        adaptive={compact ? false : options.adaptive}
        progress={progress}
        onError={(error) => log("error", error.message)}
        onQualityChange={(count) => log("info", `La cantidad se ajustó a ${count.toLocaleString("es-AR")} píxeles para mantener la fluidez.`)}
        fallback={<p className="stage-message">Este navegador no tiene WebGL2.</p>}
      />
      {mode === "scroll" && !compact && (
        <div ref={scroller} className="field-scroll" tabIndex={0} aria-label="Zona de scroll"><div style={{ height: `${(last + 1) * 100}%` }} /></div>
      )}
    </div>
  );
}
