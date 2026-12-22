// Writes the table of every option of PixelGridConfig in API.md, from the comments of its types
// and the real defaults. `--check` only fails if it is out of date; `npm run typecheck` runs that.
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";
import { build } from "esbuild";

const START = "<!-- options:start -->";
const END = "<!-- options:end -->";
const source = "packages/effects/src/entities/pixel-grid/types.ts";
const check = process.argv.includes("--check");

const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile("tsconfig.json", ts.sys.readFile).config, ts.sys, process.cwd());
const program = ts.createProgram([source], options);
const checker = program.getTypeChecker();
const root = program.getSourceFile(source).statements.find((node) => ts.isInterfaceDeclaration(node) && node.name.text === "PixelGridConfig");

/** The defaults, from the library itself. */
const { outputFiles } = await build({
  entryPoints: ["packages/effects/src/entities/pixel-grid/normalizeConfig.ts"],
  bundle: true, format: "esm", write: false, logLevel: "error"
});
const { resolvePixelGridConfig } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
const defaults = resolvePixelGridConfig({ colors: ["#334155", "#475569", "#64748b"], gap: 7, expandEase: 0.08, breathSpeed: 1 });
const at = (path) => path.split(".").reduce((value, key) => value?.[key], defaults);

/** Older ways of writing something else, or internal. */
const HIDDEN = new Set(["autoMorph", "maskId", "maskType", "onError"]);
const missing = [];
const cell = (text) => text.replace(/\s*\n\s*/g, " ").replaceAll("|", "\\|").trim();
const describe = (symbol) => cell(ts.displayPartsToString(symbol.getDocumentationComment(checker)));
const isDeprecated = (symbol) => symbol.getJsDocTags(checker).some(({ name }) => name === "deprecated");

function readType(symbol) {
  const type = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(symbol, root));
  const text = checker.typeToString(type, root, ts.TypeFormatFlags.InTypeAlias | ts.TypeFormatFlags.NoTruncation);
  return { type, text: type.isUnion() && type.types.every((part) => part.isStringLiteral()) ? type.types.map(({ value }) => `"${value}"`).join(" | ") : text };
}

/** Groups of options that have their own table. */
const isGroup = (type) => type.isClassOrInterface() && /Options$/.test(type.symbol.name);

function table(title, type, path = "") {
  const rows = [];
  const groups = [];
  for (const symbol of type.getProperties()) {
    if (isDeprecated(symbol) || HIDDEN.has(symbol.name)) continue;
    const own = readType(symbol);
    const full = path ? `${path}.${symbol.name}` : symbol.name;
    if (isGroup(own.type) && full !== "maskTimeline") {
      groups.push(() => table(full, own.type, full));
      continue;
    }
    if (symbol.name === "enabled" && at(full) === false) continue;
    const text = describe(symbol);
    if (!text) missing.push(title && !path ? `${title}: ${full}` : full);
    const value = title && !path ? undefined : at(full);
    const shown = value === undefined || (typeof value === "object" && value !== null) ? "" : `\`${JSON.stringify(value)}\``;
    // The column already says it
    const about = shown ? text.replace(` Default ${shown}.`, "").replace(`Default ${shown}. `, "").replace(`Default ${shown}.`, "") : text;
    rows.push(`| \`${symbol.name}\` | \`${cell(own.text)}\` | ${shown} | ${about} |`);
  }
  const head = title ? [`#### \`${title}\``, ""] : [];
  const about = path && type.symbol.getDocumentationComment(checker).length ? [describe(type.symbol), ""] : [];
  const body = rows.length ? [...head, ...about, "| Option | Type | Default | |", "|---|---|---|---|", ...rows, ""] : [];
  return [...body, ...groups.flatMap((group) => group())];
}

const find = (name) => checker.getTypeAtLocation(
  program.getSourceFile(source).statements.find((node) => ts.isInterfaceDeclaration(node) && node.name.text === name)
);
const text = [
  ...table("", checker.getTypeAtLocation(root)),
  ...table("textMask, and each one of textMasks", find("PixelGridTextMaskConfig")),
  ...table("imageMask, and each one of imageMasks", find("PixelGridImageMaskConfig")),
  ...table("maskTimeline", find("MaskTimelineOptions")),
  ...table("maskTimeline.steps[]", find("MaskTimelineStepOptions"))
].join("\n");
if (missing.length) {
  console.log(`These options have no comment in ${source}:\n  ${missing.join("\n  ")}`);
  process.exitCode = 1;
}
const file = readFileSync("API.md", "utf8").replace(/\r\n/g, "\n");
const [start, end] = [file.indexOf(START), file.indexOf(END)];
if (start < 0 || end < 0) throw new Error("API.md has no place for the options");
const next = `${file.slice(0, start + START.length)}\n\n${text}\n${file.slice(end)}`;
if (!check) writeFileSync("API.md", next);
else if (next !== file) {
  console.log("The options in API.md are out of date. Run: node scripts/options-reference.mjs");
  process.exitCode = 1;
} else console.log("options-reference: OK");
