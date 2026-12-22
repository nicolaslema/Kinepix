import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Engine as CoreEngine } from "@kinepix/core";
import { PixelGridEffect, type PixelGridConfig, type PixelGridInfluenceOptions } from "@kinepix/effects";
import { createPixelPreset, mergePixelOptions, PixelCard, PixelGridCanvas } from "@kinepix/react";
import { createGridDrawer, type GridDrawer, type PixelField as FieldInstance } from "@kinepix/gpu";
import { PixelField } from "@kinepix/gpu/react";
import { buildField, buildGrid, readValue, zoomGrid, type GridProps } from "../model/build";
import { log } from "../model/log";
import { withSeed } from "../model/seed";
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

function useSize(): [RefObject<HTMLDivElement | null>, { width: number; height: number } | null] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setSize({ width: Math.max(1, element.clientWidth), height: Math.max(1, element.clientHeight) });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

type CreateEffect = (engine: CoreEngine, width: number, height: number, config: PixelGridConfig, influence?: PixelGridInfluenceOptions) => PixelGridEffect;

function useMeasuredEffect(webgl: boolean, probe?: Probe): CreateEffect {
  const current = useRef<{ effect: PixelGridEffect; drawer: GridDrawer | null } | null>(null);
  const useWebgl = useRef(webgl);
  const applyDrawer = useCallback(() => {
    if (!current.current) return;
    current.current.drawer = useWebgl.current ? createGridDrawer() : null;
    current.current.effect.setDrawer(current.current.drawer);
  }, []);
  useEffect(() => {
    if (useWebgl.current === webgl) return;
    useWebgl.current = webgl;
    applyDrawer();
  }, [webgl, applyDrawer]);

  return useCallback((engine, width, height, config, influence) => {
    const effect = withSeed(() => new PixelGridEffect(engine, width, height, config, influence, {
      onMaskError: ({ maskId, reason }) => log("error", `No se pudo usar la máscara "${maskId}": ${reason}.`)
    }));
    current.current = { effect, drawer: null };
    applyDrawer();
    let spent = 0;
    let frames = 0;
    let since = performance.now();
    for (const name of ["update", "render"] as const) {
      const original = effect[name].bind(effect) as (...args: unknown[]) => void;
      (effect as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
        const start = performance.now();
        original(...args);
        spent += performance.now() - start;
        if (name === "render") frames++;
      };
    }
    if (probe) {
      probe.current = () => {
        const { totalCells, activeCells } = effect.getDebugSnapshot();
        const now = performance.now();
        const stats = { fps: (frames * 1000) / (now - since), script: frames ? spent / frames : 0, items: totalCells, active: activeCells, backend: current.current?.drawer?.getBackend() ?? "canvas2d" as const };
        spent = frames = 0;
        since = now;
        return stats;
      };
    }
    return effect;
  }, [probe, applyDrawer]);
}

const PREVIEW_ZOOM = 0.5;

function GridStage({ values, probe, compact }: Omit<StageProps, "engine">) {
  const [ref, size] = useSize();
  const width = size?.width;
  const zoom = compact ? PREVIEW_ZOOM : 1;
  const props = useMemo(() => buildGrid(zoom === 1 ? values : zoomGrid(values, zoom), width && width / zoom), [values, width, zoom]);
  const createGridEffect = useMeasuredEffect(readValue("grid", values, "stage.drawer") === "auto", probe);
  const get = (path: string) => readValue("grid", values, path);
  const frame = compact ? "full" : get("stage.frame");
  const background = String(get("grid.canvasBackground"));

  let content: ReactNode = null;
  if (size && get("stage.api") === "vanilla") {
    content = <VanillaGrid props={props} createEffect={createGridEffect} />;
  } else if (size) {
    const shared = { ...props, width: size.width, height: size.height, fitMode: "client" as const, createGridEffect };
    const fill = { width: "100%", height: "100%" };
    if (frame === "card") {
      content = (
        <div className="site">
          <PixelCard {...shared} mode="grid" overlayPointerEvents="hybrid" containerStyle={{ width: "min(420px, 88%)", height: 280 }} style={fill}>
            <div className="site-card">
              <strong>Plan de agosto</strong>
              <span>El texto y el botón están encima del lienzo.</span>
              <button type="button">Reservar lugar</button>
            </div>
          </PixelCard>
        </div>
      );
    } else if (frame === "page") {
      content = (
        <div className="site-page">
          <section><h2>Bajá para ver el lienzo</h2></section>
          <div className="site-band"><PixelGridCanvas {...shared} style={fill} /></div>
          <section><h2>Y volvé a subir</h2></section>
        </div>
      );
    } else content = <PixelGridCanvas {...shared} style={fill} />;
  }
  return <div ref={ref} className="stage" style={{ background }}>{content}</div>;
}

const DEFAULT_INFLUENCE: PixelGridInfluenceOptions = { hover: true, ripple: true, organic: false };

function VanillaGrid({ props, createEffect }: { props: GridProps; createEffect: CreateEffect }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const effectRef = useRef<PixelGridEffect | null>(null);
  const { quality, devicePixelRatio, influenceOptions = DEFAULT_INFLUENCE } = props;
  const config = useMemo(() => mergePixelOptions(createPixelPreset(props.preset ?? "minimal"), props.gridConfig), [props]);
  const latest = useRef({ config, influenceOptions });
  latest.current = { config, influenceOptions };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const { clientWidth: width, clientHeight: height } = canvas;
    const engine = new CoreEngine({ canvas, width, height, quality, devicePixelRatio });
    const effect = createEffect(engine, width, height, latest.current.config, latest.current.influenceOptions);
    effectRef.current = effect;
    engine.addEntity(effect);
    engine.start();
    const ripple = (event: MouseEvent) => effect.triggerRipple(event.offsetX, event.offsetY);
    canvas.addEventListener("click", ripple);
    const observer = new ResizeObserver(() => {
      engine.resize(canvas.clientWidth, canvas.clientHeight);
      effect.resize(canvas.clientWidth, canvas.clientHeight);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      canvas.removeEventListener("click", ripple);
      engine.destroy();
      effectRef.current = null;
    };
  }, [quality, devicePixelRatio, createEffect]);

  // Everything else changes live, without restarting the grid
  useEffect(() => effectRef.current?.setOptions(config, influenceOptions), [config, influenceOptions]);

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
