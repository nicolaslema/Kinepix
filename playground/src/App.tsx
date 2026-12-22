import { useDeferredValue, useEffect, useReducer, useRef, useState } from "react";
import { clearLog } from "./model/log";
import { scenesFor, type Scene } from "./model/scenes";
import type { Engine } from "./model/schema";
import { activeSide, decode, encode, findScene, initialState, loadSaved, reduceHistory, storeSaved, type View } from "./model/store";
import { Segmented } from "./ui/controls";
import { Panel } from "./ui/Panel";
import { Stage, type Stats } from "./ui/Stage";
import { CodeDialog, Gallery, StatusBar, Sweep } from "./ui/views";

const ENGINES = [["grid", "Grilla 2D"], ["field", "Campo GPU"]] as const;
const VIEWS = [["scene", "Escena"], ["compare", "Comparar"], ["sweep", "Barrido"], ["gallery", "Galería"]] as const;

export function App() {
  const [history, dispatch] = useReducer(reduceHistory, null, () => ({
    past: [], future: [], last: "", at: 0, now: decode(location.hash.slice(1)) ?? initialState()
  }));
  const state = history.now;
  const side = activeSide(state);
  const setup = state[side];
  const [saved, setSaved] = useState(loadSaved);
  const [showCode, setShowCode] = useState(false);
  const [notice, setNotice] = useState("");
  const probe = useRef<(() => Stats | null) | null>(null);
  // Controls answer right away; the stages follow when there is time
  const a = useDeferredValue(state.a.values);
  const b = useDeferredValue(state.b.values);

  useEffect(() => {
    const timer = setTimeout(() => window.history.replaceState(null, "", `#${encode(state)}`), 200);
    return () => clearTimeout(timer);
  }, [state]);
  useEffect(() => {
    const load = () => {
      const next = decode(location.hash.slice(1));
      if (next) dispatch({ type: "load", state: next });
    };
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, []);
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || (event.target as Element).matches("input[type=text], input[type=search], input[type=number], textarea")) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      dispatch({ type: key === "y" || event.shiftKey ? "redo" : "undo" });
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const own = saved.filter((scene) => scene.engine === state.engine);
  const all = [...scenesFor(state.engine), ...own];
  const open = (scene: Scene) => {
    clearLog();
    dispatch({ type: "scene", scene });
  };
  const store = (next: Scene[]) => {
    setSaved(next);
    storeSaved(next);
  };
  const save = () => {
    const name = `Mi escena ${saved.length + 1}`;
    const scene: Scene = { id: `own-${Date.now()}`, name, engine: state.engine, about: "Guardada en este navegador.", values: setup.values };
    store([...saved, scene]);
    dispatch({ type: "scene", scene });
    setNotice(`Guardada como “${name}”.`);
  };
  const share = () => {
    const url = `${location.origin}${location.pathname}#${encode(state)}`;
    navigator.clipboard.writeText(url).then(() => setNotice("Enlace copiado."), () => setNotice("Copiá el enlace desde la barra de direcciones."));
  };
  const origin = findScene(setup.scene, saved);
  const edited = !origin || JSON.stringify(origin.values) !== JSON.stringify(setup.values);
  const sideName = (key: "a" | "b") => findScene(state[key].scene, saved)?.name ?? "Sin título";

  return (
    <div className="app" data-view={state.view}>
      <header className="top">
        <h1>Kinepix</h1>
        <Segmented<Engine> label="Motor" value={state.engine} options={ENGINES} onChange={(engine) => { clearLog(); dispatch({ type: "engine", engine }); }} />
        <Segmented<View> label="Vista" value={state.view} options={VIEWS} onChange={(view) => { clearLog(); dispatch({ type: "view", view }); }} />
        <div className="actions">
          <span role="status" className="notice">{notice}</span>
          <button type="button" disabled={!history.past.length} onClick={() => dispatch({ type: "undo" })}>Deshacer</button>
          <button type="button" disabled={!history.future.length} onClick={() => dispatch({ type: "redo" })}>Rehacer</button>
          <button type="button" onClick={share}>Copiar enlace</button>
          <button type="button" className="primary" onClick={() => setShowCode(true)}>Ver código</button>
        </div>
      </header>

      <nav className="scenes" aria-label="Escenas">
        <ul>
          {all.map((scene) => (
            <li key={scene.id}>
              <button type="button" aria-current={scene.id === setup.scene && state.view !== "gallery"} title={scene.about} onClick={() => open(scene)}>
                <span className="swatch" aria-hidden="true" style={{ background: String(scene.values["grid.canvasBackground"] ?? scene.values["field.background"] ?? "#000") }}>
                  {((scene.values["grid.colors"] ?? scene.values["shapes.palette"] ?? ["#5fe0e0", "#ff9452", "#ffe0a3"]) as string[]).slice(0, 3).map((color, i) => <i key={i} style={{ background: color }} />)}
                </span>
                {scene.name}
              </button>
              {own.includes(scene) && <button type="button" className="quiet" aria-label={`Borrar ${scene.name}`} onClick={() => store(saved.filter((other) => other !== scene))}>×</button>}
            </li>
          ))}
        </ul>
        <div className="scene-actions">
          <button type="button" disabled={!edited} onClick={save}>Guardar como escena</button>
          <button type="button" disabled={!edited || !origin} onClick={() => origin && open(origin)}>Descartar cambios</button>
        </div>
      </nav>

      <main>
        {state.view === "scene" && <Stage engine={state.engine} values={a} probe={probe} />}
        {state.view === "compare" && (
          <div className="compare">
            {(["a", "b"] as const).map((key) => (
              <figure key={key} className={key === side ? "is-current" : undefined}>
                <Stage engine={state.engine} values={key === "a" ? a : b} probe={key === side ? probe : undefined} />
                <figcaption>
                  <button type="button" aria-pressed={key === side} onClick={() => dispatch({ type: "side", side: key })}>Editar {key.toUpperCase()}</button>
                  <span>{sideName(key)}</span>
                  <button type="button" onClick={() => dispatch({ type: "copy", from: key })}>Copiar en {key === "a" ? "B" : "A"}</button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        {state.view === "sweep" && (
          <Sweep engine={state.engine} values={a} path={state.sweep} onPath={(path) => dispatch({ type: "sweep", path })}
            onUse={(path, value) => { dispatch({ type: "set", path, value }); dispatch({ type: "view", view: "scene" }); }} />
        )}
        {state.view === "gallery" && <Gallery engine={state.engine} scenes={all} onOpen={open} />}
      </main>

      {state.view !== "gallery" && (
        <Panel engine={state.engine} values={setup.values} onSet={(path, value) => dispatch({ type: "set", path, value })}
          onReset={(paths) => dispatch({ type: "reset", paths })} onSweep={(path) => dispatch({ type: "sweep", path })} />
      )}
      <StatusBar engine={state.engine} probe={probe} measuring={state.view === "scene" || state.view === "compare"} />
      {showCode && (
        <CodeDialog engine={state.engine} values={setup.values} onClose={() => setShowCode(false)}
          onApply={(engine, values) => dispatch({ type: "load", state: { ...initialState(engine), a: { scene: "", values } } })} />
      )}
    </div>
  );
}
