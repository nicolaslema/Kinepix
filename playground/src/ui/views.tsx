import { useEffect, useMemo, useRef, useState } from "react";
import { findOption, groupsFor } from "../model/build";
import { generateCode, parseSetup, type CodeFormat } from "../model/code";
import { clearLog, useLog } from "../model/log";
import type { Scene } from "../model/scenes";
import { optionsOf, sameValue, sweepValues, type Engine, type Option, type Value, type Values } from "../model/schema";
import { Segmented } from "./controls";
import { Stage, type Probe, type Stats } from "./Stage";

const format = (option: Option, value: Value): string => {
  if (option.type === "toggle") return value ? "Activado" : "Desactivado";
  if (option.type === "select") return option.options.find(([key]) => key === value)?.[1] ?? String(value);
  return `${Number(value).toLocaleString("es-AR", { maximumFractionDigits: 5 })}${option.type === "range" && option.unit ? ` ${option.unit}` : ""}`;
};

/** One option with all its values at once, like a contact sheet. */
export function Sweep({ engine, values, path, onPath, onUse }: {
  engine: Engine; values: Values; path: string; onPath: (path: string) => void; onUse: (path: string, value: Value) => void;
}) {
  const groups = groupsFor(engine);
  const option = findOption(engine, path) ?? (findOption(engine, engine === "grid" ? "grid.gap" : "field.count") as Option);
  const group = groups.find((item) => optionsOf([item]).includes(option));
  const steps = useMemo(() => {
    // The option must be on to see it change
    const base = group?.toggle && group.toggle !== option ? { ...values, [group.toggle.path]: true } : values;
    return sweepValues(option).map((value) => ({ value, values: { ...base, [option.path]: value } }));
  }, [values, option, group]);
  const current = values[option.path] ?? option.default;
  return (
    <div className="sheet">
      <div className="sheet-head">
        <label>Opción a barrer{" "}
          <select value={option.path} onChange={(event) => onPath(event.target.value)}>
            {groups.map((item) => {
              const list = optionsOf([item]).filter((candidate) => sweepValues(candidate).length > 1);
              return list.length > 0 && (
                <optgroup key={item.id} label={item.title}>
                  {list.map((candidate) => <option key={candidate.path} value={candidate.path}>{candidate === item.toggle ? "Activar" : candidate.label}</option>)}
                </optgroup>
              );
            })}
          </select>
        </label>
        <p className="hint">El resto queda igual. Elegí un valor para usarlo en la escena.</p>
      </div>
      <div className="tiles">
        {steps.map((step) => (
          <figure key={String(step.value)} className={sameValue(step.value, current) ? "is-current" : undefined}>
            <Stage engine={engine} values={step.values} compact={option.path !== "field.count" && option.path !== "stage.frame"} />
            <figcaption>
              <strong>{format(option, step.value)}</strong>
              <button type="button" onClick={() => onUse(option.path, step.value)}>Usar</button>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

/** Every scene running at once, to notice at a glance what broke. */
export function Gallery({ engine, scenes, onOpen }: { engine: Engine; scenes: Scene[]; onOpen: (scene: Scene) => void }) {
  return (
    <div className="sheet">
      <div className="tiles">
        {scenes.map((scene) => (
          <figure key={scene.id}>
            <Stage engine={engine} values={scene.values} compact />
            <figcaption>
              <strong>{scene.name}</strong>
              <button type="button" onClick={() => onOpen(scene)}>Abrir</button>
              <span>{scene.about}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

export function StatusBar({ engine, probe, measuring }: { engine: Engine; probe: Probe; /** False when there are several stages at once. */ measuring: boolean }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const entries = useLog();
  useEffect(() => {
    const timer = setInterval(() => setStats(probe.current?.() ?? null), 700);
    return () => clearInterval(timer);
  }, [probe]);
  const problems = entries.filter((entry) => entry.level !== "info").length;
  const number = (value: number, digits = 0) => value.toLocaleString("es-AR", { maximumFractionDigits: digits, minimumFractionDigits: digits });
  return (
    <footer className="status">
      {!measuring ? <p>La velocidad se mide en Escena y en Comparar.</p> : <dl>
        <div><dt>Velocidad</dt><dd>{stats ? `${number(stats.fps)} fps` : "Sin datos"}</dd></div>
        <div><dt>JavaScript por cuadro</dt><dd>{stats ? `${number(stats.script, 1)} ms` : "Sin datos"}</dd></div>
        <div><dt>{engine === "grid" ? "Celdas" : "Píxeles"}</dt><dd>{stats ? number(stats.items) : "Sin datos"}</dd></div>
        {stats?.backend && <div><dt>Dibujo</dt><dd>{stats.backend === "webgl2" ? "WebGL2" : "Canvas 2D"}</dd></div>}
        {stats?.active !== undefined && <div><dt>Activas</dt><dd>{number(stats.active)}</dd></div>}
      </dl>}
      <details className={problems ? "has-problems" : undefined}>
        <summary>{problems ? `Avisos: ${problems}` : "Sin avisos"}</summary>
        <div className="log">
          {entries.length === 0 ? <p>La librería no informó problemas con esta configuración.</p> : (
            <>
              <ul>{entries.map((entry) => <li key={entry.text} className={`is-${entry.level}`}>{entry.text}{entry.count > 1 && ` (${entry.count} veces)`}</li>)}</ul>
              <button type="button" onClick={clearLog}>Limpiar</button>
            </>
          )}
        </div>
      </details>
    </footer>
  );
}

export function CodeDialog({ engine, values, onClose, onApply }: {
  engine: Engine; values: Values; onClose: () => void; onApply: (engine: Engine, values: Values) => void;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [kind, setKind] = useState<CodeFormat>("react");
  const [draft, setDraft] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const code = useMemo(() => generateCode(engine, values, kind), [engine, values, kind]);
  useEffect(() => ref.current?.showModal(), []);
  const apply = () => {
    try {
      const setup = parseSetup(draft ?? code);
      onApply(setup.engine, setup.values);
      onClose();
    } catch (error) {
      setMessage(`No se pudo leer la configuración. ${error instanceof Error ? error.message : ""}`);
    }
  };
  return (
    <dialog ref={ref} className="code" onClose={onClose} aria-label="Código de esta configuración">
      <header>
        <Segmented label="Formato" value={kind} options={[["react", "React"], ["vanilla", "Sin React"], ["json", "Configuración"]]} onChange={(next) => { setKind(next); setDraft(null); setMessage(""); }} />
        <button type="button" onClick={() => ref.current?.close()}>Cerrar</button>
      </header>
      <textarea readOnly={kind !== "json"} spellCheck={false} aria-label="Código" value={draft ?? code} onChange={(event) => setDraft(event.target.value)} />
      <footer>
        <button type="button" className="primary" onClick={() => navigator.clipboard.writeText(draft ?? code).then(() => setMessage("Copiado."), () => setMessage("El navegador no permitió copiar. Seleccioná el texto."))}>Copiar</button>
        {kind === "json" && <button type="button" onClick={apply}>Aplicar</button>}
        <span role="status">{message || (kind === "json" ? "También podés pegar una configuración y aplicarla." : "Solo incluye lo que cambiaste.")}</span>
      </footer>
    </dialog>
  );
}
