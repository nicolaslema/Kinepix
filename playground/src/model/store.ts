import { cleanValues } from "./build";
import { isUpload } from "./images";
import { scenes, scenesFor, type Scene } from "./scenes";
import type { Engine, Value, Values } from "./schema";

export type View = "scene" | "compare" | "sweep" | "gallery";
export type Side = "a" | "b";
export interface Setup {
  /** Scene it started from. */
  scene: string;
  values: Values;
}
export interface State {
  engine: Engine;
  view: View;
  side: Side;
  a: Setup;
  b: Setup;
  sweep: string;
}

export const DEFAULT_SWEEP: Record<Engine, string> = { grid: "grid.gap", field: "field.count" };
const fromScene = (scene: Scene): Setup => ({ scene: scene.id, values: scene.values });

export function initialState(engine: Engine = "grid"): State {
  const setup = fromScene(scenesFor(engine)[0]);
  return { engine, view: "scene", side: "a", a: setup, b: setup, sweep: DEFAULT_SWEEP[engine] };
}

export const activeSide = (state: State): Side => (state.view === "compare" ? state.side : "a");

export type Action =
  | { type: "engine"; engine: Engine }
  | { type: "view"; view: View }
  | { type: "side"; side: Side }
  | { type: "scene"; scene: Scene }
  | { type: "set"; path: string; value: Value }
  | { type: "reset"; paths: string[] }
  | { type: "copy"; from: Side }
  | { type: "sweep"; path: string }
  | { type: "load"; state: State };

export function reduce(state: State, action: Action): State {
  const side = activeSide(state);
  const edit = (values: Values): State => ({ ...state, [side]: { ...state[side], values: cleanValues(state.engine, values) } });
  switch (action.type) {
    case "engine": return action.engine === state.engine ? state : { ...initialState(action.engine), view: state.view };
    // Comparing starts from what is on screen, so that only the next changes differ
    case "view": return { ...state, view: action.view, ...(action.view === "compare" && state.view !== "compare" ? { b: state.a, side: "b" as const } : {}) };
    case "side": return { ...state, side: action.side };
    case "scene": return { ...state, view: state.view === "gallery" ? "scene" : state.view, [side]: fromScene(action.scene) };
    case "set": return edit({ ...state[side].values, [action.path]: action.value });
    case "reset": return edit(Object.fromEntries(Object.entries(state[side].values).filter(([path]) => !action.paths.includes(path))));
    case "copy": return action.from === "a" ? { ...state, b: state.a } : { ...state, a: state.b };
    case "sweep": return { ...state, view: "sweep", sweep: action.path };
    case "load": return action.state;
  }
}

export interface History {
  past: State[];
  now: State;
  future: State[];
  /** Path being dragged, so that a whole drag is a single step. */
  last: string;
  at: number;
}

export function reduceHistory(history: History, action: Action | { type: "undo" } | { type: "redo" }): History {
  const { past, now, future } = history;
  if (action.type === "undo") return past.length ? { ...history, past: past.slice(0, -1), now: past[past.length - 1], future: [now, ...future], last: "" } : history;
  if (action.type === "redo") return future.length ? { ...history, past: [...past, now], now: future[0], future: future.slice(1), last: "" } : history;
  const next = reduce(now, action);
  if (next === now) return history;
  const last = action.type === "set" ? action.path : "";
  const merge = last !== "" && last === history.last && Date.now() - history.at < 800;
  return { past: merge ? past : [...past, now].slice(-100), now: next, future: [], last, at: Date.now() };
}

// ------------------------------------------------------------------ links and saved scenes

const isEngine = (value: unknown): value is Engine => value === "grid" || value === "field";
const VIEWS: View[] = ["scene", "compare", "sweep", "gallery"];

export function encode(state: State): string {
  const pack = ({ scene, values }: Setup) => ({ s: scene, v: values });
  const data = { e: state.engine, w: state.view, p: state.sweep, a: pack(state.a), ...(state.view === "compare" ? { b: pack(state.b) } : {}) };
  // The files stay in this browser: links fall back to the default image
  const json = JSON.stringify(data, (_key, value) => (typeof value === "string" && isUpload(value) ? undefined : value));
  return btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decode(text: string): State | null {
  try {
    const bytes = Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!isEngine(data.e)) return null;
    const unpack = (raw: { s?: unknown; v?: Values } | undefined): Setup => ({ scene: String(raw?.s ?? ""), values: cleanValues(data.e, raw?.v ?? {}) });
    const base = initialState(data.e);
    return { ...base, view: VIEWS.includes(data.w) ? data.w : "scene", sweep: typeof data.p === "string" ? data.p : base.sweep, a: unpack(data.a), b: unpack(data.b ?? data.a) };
  } catch {
    return null;
  }
}

const STORAGE_KEY = "kinepix-playground-scenes";
export function loadSaved(): Scene[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as Scene[];
    return saved.filter((scene) => isEngine(scene.engine)).map((scene) => ({ ...scene, values: cleanValues(scene.engine, scene.values) }));
  } catch {
    return [];
  }
}
export const storeSaved = (saved: Scene[]): void => localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
export const findScene = (id: string, saved: Scene[]): Scene | undefined => [...scenes, ...saved].find((scene) => scene.id === id);
