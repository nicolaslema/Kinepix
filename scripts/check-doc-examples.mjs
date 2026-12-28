// Compiles every ts and tsx example of the guides against the source of the packages, so that they
// cannot get out of date. Runs as part of `npm run typecheck`.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

// Docs/ is not in the repository: its guide is only checked where it exists
const guides = ["Docs/REACT.md", "README.md", ...["core", "effects", "react", "kinepix"].map((name) => `packages/${name}/README.md`)].filter((guide) => existsSync(guide));
const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile("tsconfig.json", ts.sys.readFile).config, ts.sys, process.cwd());

const examples = new Map();
for (const guide of guides) {
  const text = readFileSync(guide, "utf8").replace(/\r\n/g, "\n");
  for (const match of text.matchAll(/^```tsx?\n([\s\S]*?)^```/gm)) {
    const line = text.slice(0, match.index).split("\n").length + 1;
    examples.set(resolve(`doc-example-${examples.size}.tsx`).replaceAll("\\", "/"), { guide, line, code: match[1] });
  }
}
if (examples.size === 0) throw new Error("No examples were found");

const host = ts.createCompilerHost(options);
const { fileExists, readFile } = host;
const find = (path) => examples.get(path.replaceAll("\\", "/"));
host.fileExists = (path) => Boolean(find(path)) || fileExists(path);
host.readFile = (path) => find(path)?.code ?? readFile(path);
const getSourceFile = host.getSourceFile;
host.getSourceFile = (path, target, ...rest) => {
  const example = find(path);
  return example ? ts.createSourceFile(path, example.code, target, true) : getSourceFile(path, target, ...rest);
};

const program = ts.createProgram([...examples.keys()], { ...options, noEmit: true, noImplicitReturns: false, noImplicitOverride: false }, host);
const problems = ts.getPreEmitDiagnostics(program);
for (const { file, start, messageText } of problems) {
  const example = file && find(file.fileName);
  const line = file ? file.getLineAndCharacterOfPosition(start).line : 0;
  console.log(`${example ? `${example.guide}:${example.line + line}` : file?.fileName}: ${ts.flattenDiagnosticMessageText(messageText, "\n")}`);
}
if (problems.length) process.exitCode = 1;
else console.log(`check-doc-examples: OK (${examples.size} examples)`);
