import type { PixelGridOptions } from "./types";

const read = (text: PixelGridOptions["text"]): string => (typeof text === "object" ? text.text : (text ?? "")).trim();

/** What the canvas says to assistive technology: its label, or the texts it draws. Empty if it is only decoration. */
export function getGridLabel({ label, text, sequence }: Pick<PixelGridOptions, "label" | "text" | "sequence">): string {
  if (label !== undefined) return label;
  const steps = Array.isArray(sequence) ? sequence : (sequence?.steps ?? []);
  const texts = steps.length ? steps.map((step) => read(step.text)) : [read(text)];
  return [...new Set(texts.filter(Boolean))].join(", ");
}
