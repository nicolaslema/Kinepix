import { describe, expect, it } from "vitest";
import { generateCode, parseSetup } from "./code";
import { scenes } from "./scenes";
import { decode, encode, initialState, reduceHistory, type History } from "./store";

const start = (): History => ({ past: [], now: initialState(), future: [], last: "", at: 0 });

describe("playground store", () => {
  it.each(scenes.map((scene) => [scene.name, scene] as const))("a link to %s restores it", (_name, scene) => {
    const state = { ...initialState(scene.engine), a: { scene: scene.id, values: scene.values } };
    expect(decode(encode(state))?.a).toEqual(state.a);
  });

  it("ignores broken links", () => {
    expect(decode("")).toBeNull();
    expect(decode("%%%")).toBeNull();
    expect(decode(btoa('{"e":"other"}'))).toBeNull();
  });

  it("undoes a whole drag at once, and redoes it", () => {
    let history = start();
    for (const value of [9, 10, 11]) history = reduceHistory(history, { type: "set", path: "grid.gap", value });
    expect(history.past).toHaveLength(1);
    const edited = history.now;
    history = reduceHistory(history, { type: "undo" });
    expect(history.now).toEqual(start().now);
    expect(reduceHistory(history, { type: "redo" }).now).toBe(edited);
  });

  it("comparing starts from the current scene and edits only one side", () => {
    let history = reduceHistory(start(), { type: "set", path: "grid.gap", value: 20 });
    history = reduceHistory(history, { type: "view", view: "compare" });
    history = reduceHistory(history, { type: "set", path: "grid.gap", value: 30 });
    expect([history.now.a.values["grid.gap"], history.now.b.values["grid.gap"]]).toEqual([20, 30]);
  });

  it("exports a configuration that can be imported, and code without embedded files", () => {
    for (const scene of scenes) {
      expect(parseSetup(generateCode(scene.engine, scene.values, "json"))).toEqual({ engine: scene.engine, values: scene.values });
      for (const format of ["react", "vanilla"] as const) {
        const code = generateCode(scene.engine, scene.values, format);
        expect(code).not.toMatch(/data:|undefined|\[object/);
      }
    }
    expect(() => parseSetup("{}")).toThrow("engine");
  });
});
