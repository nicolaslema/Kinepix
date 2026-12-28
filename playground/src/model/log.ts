import { useSyncExternalStore } from "react";

export interface LogEntry {
  level: "error" | "warning" | "info";
  text: string;
  count: number;
}

let entries: LogEntry[] = [];
const listeners = new Set<() => void>();
const set = (next: LogEntry[]): void => {
  entries = next;
  listeners.forEach((listener) => listener());
};

export function log(level: LogEntry["level"], text: string): void {
  const known = entries.find((entry) => entry.text === text);
  if (known) set(entries.map((entry) => (entry === known ? { ...entry, count: entry.count + 1 } : entry)));
  else set([{ level, text, count: 1 }, ...entries].slice(0, 50));
}
export const clearLog = (): void => set([]);

export const useLog = (): LogEntry[] =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => entries);

/** Shows in the page what the library reports through the console. */
export function captureLibraryMessages(): void {
  const warn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    const text = args.map(String).join(" ");
    if (/^\[(PixelGridEffect|@?kinepix)/.test(text)) queueMicrotask(() => log("warning", text));
    warn(...args);
  };
  window.addEventListener("error", (event) => log("error", event.message));
  window.addEventListener("unhandledrejection", (event) => log("error", String(event.reason)));
}
