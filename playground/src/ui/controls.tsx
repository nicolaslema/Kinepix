import { useEffect, useId, useState, type ReactNode } from "react";
import { SHAPE_KINDS, SHAPE_MOTIONS } from "../model/field-options";
import { addUpload, images } from "../model/images";
import { log } from "../model/log";
import { sweepValues, type Option, type SequenceStep, type ShapeEntry, type Value } from "../model/schema";

interface ControlProps<T extends Value> {
  id: string;
  value: T;
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{text}</button>
      ))}
    </div>
  );
}

function Select<T extends string>({ id, label, value, options, onChange }: {
  id?: string; label?: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (value: T) => void;
}) {
  return (
    <select id={id} aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  );
}

/** Keeps what is being typed, and only applies it when it is a valid number. */
function NumberField({ id, label, value, min, max, step, onChange }: {
  id?: string; label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      id={id} type="number" inputMode="decimal" aria-label={label} min={min} max={max} step={step}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = event.target.valueAsNumber;
        if (Number.isFinite(next) && next >= min && next <= max) onChange(next);
      }}
      onBlur={() => {
        const typed = Number(draft);
        if (draft && Number.isFinite(typed)) onChange(Math.min(max, Math.max(min, typed)));
        setDraft(null);
      }}
    />
  );
}

function PaletteControl({ id, value, onChange }: ControlProps<string[]>) {
  const replace = (index: number, color: string) => onChange(value.map((old, i) => (i === index ? color : old)));
  return (
    <div className="palette" id={id}>
      {value.map((color, i) => (
        <input key={i} type="color" aria-label={`Color ${i + 1}`} value={color} onChange={(event) => replace(i, event.target.value)} />
      ))}
      {value.length < 8 && <button type="button" onClick={() => onChange([...value, value[value.length - 1] ?? "#ff9452"])} aria-label="Agregar color">+</button>}
      {value.length > 0 && <button type="button" onClick={() => onChange(value.slice(0, -1))} aria-label="Quitar el último color">−</button>}
    </div>
  );
}

function ImageControl({ id, label, value, onChange }: { id?: string; label?: string; value: string; onChange: (value: string) => void }) {
  const upload = (file: File | undefined) => {
    if (!file) return;
    addUpload(file).then(onChange, () => log("error", `No se pudo leer "${file.name}". Probá con un PNG, JPG, WebP o SVG.`));
  };
  return (
    <div className="image-control">
      <Select id={id} label={label} value={images.has(value) ? value : "sphere"} options={[...images].map(([key, image]) => [key, image.label] as const)} onChange={onChange} />
      <label className="button">Subir<input type="file" accept="image/*" onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }} /></label>
    </div>
  );
}

/** Ordered list of cards with buttons to move, remove and add. */
function ListEditor<T>({ items, onChange, create, name, max, children }: {
  items: T[]; onChange: (items: T[]) => void; create: () => T; name: string; max: number;
  children: (item: T, update: (patch: Partial<T>) => void) => ReactNode;
}) {
  const move = (from: number, to: number) => {
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  return (
    <div className="list-editor">
      <ol>
        {items.map((item, i) => (
          <li key={i}>
            <div className="list-fields">{children(item, (patch) => onChange(items.map((old, j) => (j === i ? { ...old, ...patch } : old))))}</div>
            <div className="list-actions">
              <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Subir ${name} ${i + 1}`}>↑</button>
              <button type="button" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} aria-label={`Bajar ${name} ${i + 1}`}>↓</button>
              <button type="button" disabled={items.length === 1} onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Quitar ${name} ${i + 1}`}>×</button>
            </div>
          </li>
        ))}
      </ol>
      {items.length < max && <button type="button" onClick={() => onChange([...items, create()])}>Agregar {name}</button>}
    </div>
  );
}

const STEP_TYPES = [["text", "Texto"], ["image", "Imagen"], ["both", "Texto e imagen"]] as const;
const STEP_MODES = [["morph", "Se transforma"], ["fade", "Se funde"], ["dissolve", "Se disuelve"], ["travel", "Viaja"]] as const;
const STEP_BLENDS = [["max", "Unión"], ["multiply", "Intersección"], ["add", "Suma"]] as const;

function SequenceControl({ value, onChange }: ControlProps<SequenceStep[]>) {
  return (
    <ListEditor items={value} onChange={onChange} name="paso" max={8}
      create={(): SequenceStep => ({ type: "text", text: "NUEVO", image: "sphere", blend: "max", holdMs: 1500, mode: "morph", durationMs: 1200 })}>
      {(step, update) => (
        <>
          <Select label="Contenido" value={step.type} options={STEP_TYPES} onChange={(type) => update({ type })} />
          {step.type !== "image" && <input type="text" aria-label="Texto" value={step.text} onChange={(event) => update({ text: event.target.value })} />}
          {step.type !== "text" && <ImageControl label="Imagen" value={step.image} onChange={(image) => update({ image })} />}
          {step.type === "both"
            ? <Select label="Mezcla" value={step.blend} options={STEP_BLENDS} onChange={(blend) => update({ blend })} />
            : <Select label="Transición" value={step.mode} options={STEP_MODES} onChange={(mode) => update({ mode })} />}
          <label className="inline">Se queda <NumberField label="Milisegundos que se queda" value={step.holdMs} min={0} max={20000} step={100} onChange={(holdMs) => update({ holdMs })} /> ms</label>
          <label className="inline">Cambia en <NumberField label="Milisegundos del cambio" value={step.durationMs} min={0} max={20000} step={100} onChange={(durationMs) => update({ durationMs })} /> ms</label>
        </>
      )}
    </ListEditor>
  );
}

function ShapesControl({ value, onChange }: ControlProps<ShapeEntry[]>) {
  return (
    <ListEditor items={value} onChange={onChange} name="forma" max={8} create={(): ShapeEntry => ({ kind: "text", text: "NUEVA" })}>
      {(entry, update) => (
        <>
          <Select label="Forma" value={entry.kind} options={SHAPE_KINDS} onChange={(kind) => update({ kind })} />
          <Select label="Movimiento" value={entry.motion ?? "own"} options={SHAPE_MOTIONS} onChange={(motion) => update({ motion: motion === "own" ? undefined : motion })} />
          {entry.kind === "text" && <input type="text" aria-label="Texto, con / para separar líneas" value={entry.text ?? ""} onChange={(event) => update({ text: event.target.value })} />}
          {entry.kind === "image" && <ImageControl label="Imagen" value={entry.image ?? "rocket"} onChange={(image) => update({ image })} />}
        </>
      )}
    </ListEditor>
  );
}

function TextControl({ id, value, onChange }: ControlProps<string>) {
  // Each change redraws the mask: wait until the typing pauses
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onChange(draft), 250);
    return () => clearTimeout(timer);
  });
  return <input id={id} type="text" value={draft} onChange={(event) => setDraft(event.target.value)} />;
}

export function OptionRow({ option, value, changed, onChange, onReset, onSweep }: {
  option: Option; value: Value; changed: boolean; onChange: (value: Value) => void; onReset: () => void; onSweep: () => void;
}) {
  const id = useId();
  const canSweep = sweepValues(option).length > 1;
  const stacked = !["toggle", "color"].includes(option.type);
  return (
    <div className={`option${changed ? " is-changed" : ""}${stacked ? " is-stacked" : ""}`} data-path={option.path}>
      <div className="option-head">
        <label htmlFor={id}>{option.label}</label>
        {changed && <button type="button" className="quiet" onClick={onReset} title="Volver al valor por defecto" aria-label={`Restablecer ${option.label}`}>↺</button>}
        {canSweep && (
          <button type="button" className="quiet sweep-button" onClick={onSweep} title="Ver todos los valores a la vez" aria-label={`Barrer ${option.label}`}>
            <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden="true"><path d="M0 0h2v2H0zM5.5 0h3v3h-3zM10 0h4v4h-4zM0 6h2v2H0zM5.5 6h3v3h-3zM10 6h4v4h-4z" fill="currentColor" /></svg>
          </button>
        )}
        {option.type === "range" && (
          <span className="number">
            <NumberField label={`${option.label}, valor`} value={value as number} min={option.min} max={option.max} step={option.step} onChange={onChange} />
            {option.unit && <span aria-hidden="true">{option.unit}</span>}
          </span>
        )}
        {option.type === "toggle" && <input id={id} type="checkbox" role="switch" checked={value as boolean} onChange={(event) => onChange(event.target.checked)} />}
        {option.type === "color" && <input id={id} type="color" value={value as string} onChange={(event) => onChange(event.target.value)} />}
      </div>
      {option.type === "range" && (
        <input
          id={id} type="range" className="pixels" min={option.min} max={option.max} step={option.step} value={value as number}
          style={{ ["--fill" as string]: `${((Number(value) - option.min) / (option.max - option.min)) * 100}%` }}
          onChange={(event) => onChange(event.target.valueAsNumber)}
        />
      )}
      {option.type === "select" && <Select id={id} value={value as string} options={option.options} onChange={onChange} />}
      {option.type === "text" && <TextControl id={id} value={value as string} onChange={onChange} />}
      {option.type === "image" && <ImageControl id={id} value={value as string} onChange={onChange} />}
      {option.type === "palette" && <PaletteControl id={id} value={value as string[]} onChange={onChange} />}
      {option.type === "sequence" && <SequenceControl id={id} value={value as SequenceStep[]} onChange={onChange} />}
      {option.type === "shapes" && <ShapesControl id={id} value={value as ShapeEntry[]} onChange={onChange} />}
      {option.hint && <p className="hint">{option.hint}</p>}
    </div>
  );
}
