import { createPixelPreset, mergePixelOptions } from "@kinepix/react";
import { buildField, buildGrid, cleanValues, readValue } from "./build";
import { findImage } from "./images";
import type { Engine, ShapeEntry, Values } from "./schema";

/** Prints a value as a JavaScript literal. Embedded files become a placeholder path. */
function literal(value: unknown, indent = 0): string {
  if (typeof value === "string") return JSON.stringify(/^(data|blob):/.test(value) ? "/tu-imagen.png" : value);
  if (value === null || typeof value !== "object") return String(value);
  const pad = "  ".repeat(indent + 1);
  const end = "  ".repeat(indent);
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item !== "object")) return `[${value.map((item) => literal(item)).join(", ")}]`;
    return `[\n${value.map((item) => pad + literal(item, indent + 1)).join(",\n")}\n${end}]`;
  }
  const entries = Object.entries(value).filter(([, child]) => child !== undefined);
  if (entries.length === 0) return "{}";
  return `{\n${entries.map(([key, child]) => `${pad}${/^[\w$]+$/.test(key) ? key : JSON.stringify(key)}: ${literal(child, indent + 1)}`).join(",\n")}\n${end}}`;
}

const attributes = (props: object): string =>
  Object.entries(props).map(([key, value]) => `\n      ${key}=${typeof value === "string" ? literal(value) : `{${literal(value, 3)}}`}`).join("");

function gridReact(values: Values): string {
  const card = values["stage.frame"] === "card";
  const { gridConfig, ...props } = buildGrid(values);
  const name = card ? "PixelCard" : "PixelGridCanvas";
  const rest = attributes(props);
  return `import { ${name} } from "@kinepix/react";

const gridConfig = ${literal(gridConfig)};

export function Demo() {
  return (
    <${name}
      width={960}
      height={600}
      fitMode="client"
      style={{ width: "100%", height: "100%" }}
      gridConfig={gridConfig}${rest}${card ? `
      overlayPointerEvents="hybrid"
    >
      <h2>Tu contenido</h2>
    </PixelCard>` : "\n    />"}
  );
}
`;
}

function gridVanilla(values: Values): string {
  const { gridConfig, preset = "minimal", influenceOptions, quality, devicePixelRatio } = buildGrid(values);
  const webgl = values["stage.drawer"] !== "canvas2d";
  const options = [quality && `quality: "${quality}"`, devicePixelRatio && `devicePixelRatio: ${devicePixelRatio}`].filter(Boolean);
  return `import { Engine } from "@kinepix/core";
import { PixelGridEffect } from "@kinepix/effects";${webgl ? `\nimport { createGridDrawer } from "@kinepix/gpu";` : ""}

const canvas = document.querySelector("canvas");
const { clientWidth: width, clientHeight: height } = canvas;
const engine = new Engine({ canvas, width, height${options.map((option) => `, ${option}`).join("")} });

const effect = new PixelGridEffect(engine, width, height, ${literal(mergePixelOptions(createPixelPreset(preset), gridConfig))}${influenceOptions ? `, ${literal(influenceOptions)}` : ""});
${webgl ? "effect.setDrawer(createGridDrawer());\n" : ""}
engine.addEntity(effect);
engine.start();
canvas.addEventListener("click", (event) => effect.triggerRipple(event.offsetX, event.offsetY));
`;
}

function fieldParts(values: Values) {
  const get = (path: string) => readValue("field", values, path);
  const list = get("shapes.list") as ShapeEntry[];
  const colors = (get("shapes.palette") as string[]).map((color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)));
  const used = new Set<string>();
  const custom = new Set<string>();
  const shapes = list.map((entry) => {
    if (entry.kind === "text") {
      used.add("textShape");
      return `textShape({
    lines: ${literal((entry.text ?? "TEXTO").split("/").map((line) => line.trim()))},
    fontFamily: "sans-serif",
    colors: { ${["edge", "top", "bottom", "side", "sideFar"].map((key, i) => `${key}: ${literal(colors[i % colors.length])}`).join(", ")} },
    depth: ${Number(get("shapes.textDepth"))}
  })`;
    }
    if (entry.kind === "image") {
      used.add("imageShape");
      return `imageShape({ src: ${literal(findImage(entry.image ?? "rocket").src)} })`;
    }
    custom.add(entry.kind);
    return entry.kind;
  });
  const { shapes: _shapes, ...options } = buildField(values);
  return {
    imports: [...used],
    setup: `${custom.size ? `// Definidas en playground/src/model/shapes.ts: ${[...custom].join(", ")}\n` : ""}const shapes = [\n  ${shapes.join(",\n  ")}\n];`,
    options,
    count: list.length
  };
}

function fieldReact(values: Values): string {
  const { imports, setup, options, count } = fieldParts(values);
  return `import { useRef } from "react";
${imports.length ? `import { ${imports.join(", ")} } from "@kinepix/gpu";\n` : ""}import { PixelField, useScrollProgress } from "@kinepix/gpu/react";

${setup}

export function Demo() {
  const section = useRef(null);
  const progress = useScrollProgress(section, shapes.length - 1);
  return (
    <section ref={section} style={{ height: "${(Math.max(1, count) + 1) * 100}vh" }}>
      <div style={{ position: "sticky", top: 0, height: "100vh" }}>
        <PixelField shapes={shapes} progress={progress}${Object.entries(options).map(([key, value]) => ` ${key}=${typeof value === "string" ? literal(value) : `{${literal(value)}}`}`).join("")} />
      </div>
    </section>
  );
}
`;
}

function fieldVanilla(values: Values): string {
  const { imports, setup, options } = fieldParts(values);
  const { pointer = true, pulseOnPress = true, ...engine } = options;
  return `import { ${["createPixelField", ...imports].join(", ")} } from "@kinepix/gpu";

${setup}

const canvas = document.querySelector("canvas");
const field = createPixelField({ canvas, shapes${Object.entries(engine).map(([key, value]) => `, ${key}: ${literal(value)}`).join("")} });
field.start();
${pointer ? `canvas.addEventListener("pointermove", (event) => field.setPointer([event.offsetX, event.offsetY]));
canvas.addEventListener("pointerleave", () => field.setPointer(null));
` : ""}${pulseOnPress ? `canvas.addEventListener("pointerdown", (event) => field.pulse([event.offsetX, event.offsetY]));
` : ""}
// De 0 a shapes.length - 1
field.setProgress(1);
`;
}

export type CodeFormat = "react" | "vanilla" | "json";

export function generateCode(engine: Engine, input: Values, format: CodeFormat): string {
  const values = cleanValues(engine, input);
  if (format === "json") return JSON.stringify({ engine, values }, null, 2);
  if (engine === "grid") return format === "react" ? gridReact(values) : gridVanilla(values);
  return format === "react" ? fieldReact(values) : fieldVanilla(values);
}

export function parseSetup(text: string): { engine: Engine; values: Values } {
  const data = JSON.parse(text) as { engine?: unknown; values?: Values };
  if ((data.engine !== "grid" && data.engine !== "field") || typeof data.values !== "object") {
    throw new Error("Falta \"engine\" (grid o field) o \"values\".");
  }
  return { engine: data.engine, values: cleanValues(data.engine, data.values ?? {}) };
}
