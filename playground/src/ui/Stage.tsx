import { Component, useCallback, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { PixelField as FieldInstance } from "@kinepix/gpu";
import { PixelField } from "@kinepix/gpu/react";
import { PixelGrid, type PixelGridHandle, type PixelGridProps } from "@kinepix/react";
import { createPixelGrid, type PixelGridEffect, type PixelGridInstance } from "kinepix";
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
    return this.state.error ? <p className="stage-message">This setup failed: {this.state.error}</p> : this.props.children;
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
  // Previews are narrow, but they must show the gap of the scene
  const props = useMemo(() => (compact ? { ...buildGrid(zoomGrid(values, PREVIEW_ZOOM)), legibleText: false } : buildGrid(values)), [values, compact]);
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

  const vanillaProps = useMemo(() => ({ ...props, onError }), [props, onError]);

  let content: ReactNode;
  if (get("stage.api") === "vanilla") {
    content = <VanillaGrid props={vanillaProps} attach={attach} />;
  } else if (frame === "card") {
    content = (
      <div className="site">
        <PixelGrid {...props} ref={attach} onError={onError} style={{ width: "min(420px, 88%)", height: 280, borderRadius: 16 }}>
          <div className="site-card">
            <strong>August plan</strong>
            <span>The text and the button are over the canvas.</span>
            <button type="button">Book a place</button>
          </div>
        </PixelGrid>
      </div>
    );
  } else if (frame === "page") {
    content = (
      <div className="site-page">
        <section><h2>Scroll down to see the canvas</h2></section>
        <div className="site-band"><PixelGrid {...props} ref={attach} onError={onError} /></div>
        <section><h2>And back up again</h2></section>
      </div>
    );
  } else content = <PixelGrid {...props} ref={attach} onError={onError} />;
  return <div className="stage"><Seed>{content}</Seed></div>;
}

/** The same grid without React. */
function VanillaGrid({ props, attach }: { props: PixelGridProps; attach: (grid: PixelGridHandle | null) => void }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<PixelGridInstance | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    if (!ref.current) return undefined;
    const grid = createPixelGrid(ref.current, latest.current);
    gridRef.current = grid;
    attach(grid);
    return () => {
      attach(null);
      grid.destroy();
    };
  }, [props.quality, attach]);
  useEffect(() => gridRef.current?.setOptions(props), [props]);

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
        onQualityChange={(count) => log("info", `The amount was set to ${count.toLocaleString("en-US")} pixels to keep it smooth.`)}
        fallback={<p className="stage-message">This browser does not have WebGL2.</p>}
      />
      {mode === "scroll" && !compact && (
        <div ref={scroller} className="field-scroll" tabIndex={0} aria-label="Scroll area"><div style={{ height: `${(last + 1) * 100}%` }} /></div>
      )}
    </div>
  );
}
