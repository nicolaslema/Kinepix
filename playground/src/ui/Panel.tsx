import { useState } from "react";
import { groupsFor, readValue } from "../model/build";
import { optionsOf, type Engine, type Group, type Option, type Value, type Values } from "../model/schema";
import { OptionRow } from "./controls";

const plain = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Panel({ engine, values, onSet, onReset, onSweep }: {
  engine: Engine; values: Values; onSet: (path: string, value: Value) => void; onReset: (paths: string[]) => void; onSweep: (path: string) => void;
}) {
  const groups = groupsFor(engine);
  const tabs = [...new Set(groups.map((group) => group.tab))];
  const [chosen, setTab] = useState(tabs[0]);
  const [search, setSearch] = useState("");
  const tab = tabs.includes(chosen) ? chosen : tabs[0];
  const query = plain(search.trim());

  const get = (path: string): Value => readValue(engine, values, path);
  const changes = (list: Group[]): string[] => optionsOf(list).map((option) => option.path).filter((path) => path in values);
  const matches = (group: Group, option: Option): boolean => plain(`${group.title} ${option.label} ${option.path}`).includes(query);
  const shown = query
    ? groups.map((group) => ({ ...group, options: group.options.filter((option) => matches(group, option)) }))
        .filter((group) => group.options.length > 0 || plain(group.title).includes(query))
    : groups.filter((group) => group.tab === tab);

  return (
    <aside className="panel" aria-label="Opciones">
      <div className="panel-top">
        <input type="search" placeholder="Buscar una opción" aria-label="Buscar una opción" value={search} onChange={(event) => setSearch(event.target.value)} />
        {!query && (
          <div className="tabs" role="group" aria-label="Secciones">
            {tabs.map((name) => {
              const count = changes(groups.filter((group) => group.tab === name)).length;
              return (
                <button key={name} type="button" aria-pressed={name === tab} onClick={() => setTab(name)}>
                  {name}{count > 0 && <span className="count" title={`${count} opciones cambiadas`}>{count}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="panel-body">
        {shown.map((group) => {
          const on = !group.toggle || Boolean(get(group.toggle.path));
          const visible = on ? group.options.filter((option) => query || !option.when || option.when(get)) : [];
          const changed = changes([group]);
          return (
            <section key={group.id} className="group">
              <header>
                <h2>{group.title}</h2>
                {changed.length > 0 && <button type="button" className="quiet" onClick={() => onReset(changed)}>Restablecer</button>}
                {group.toggle && <input type="checkbox" role="switch" aria-label={group.title} data-path={group.toggle.path} checked={on} onChange={(event) => onSet(group.toggle!.path, event.target.checked)} />}
              </header>
              {group.hint && (!on || visible.length === 0 || group.tab === "Efectos") && <p className="hint">{group.hint}</p>}
              {visible.map((option) => (
                <OptionRow
                  key={option.path} option={option} value={get(option.path)} changed={option.path in values}
                  onChange={(value) => onSet(option.path, value)} onReset={() => onReset([option.path])} onSweep={() => onSweep(option.path)}
                />
              ))}
            </section>
          );
        })}
        {shown.length === 0 && <p className="hint">Ninguna opción coincide con “{search}”.</p>}
      </div>
    </aside>
  );
}
