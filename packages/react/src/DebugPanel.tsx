import { useEffect, useRef, type CSSProperties } from "react";
import type { PixelGridHandle } from "./handle";

export type DebugPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const baseStyle: CSSProperties = {
  position: "absolute", zIndex: 1, margin: 0, padding: "8px 10px", pointerEvents: "none",
  background: "rgba(2, 6, 23, 0.86)", color: "#e2e8f0", borderRadius: 8,
  font: "11px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace"
};

/** Live numbers of a grid, in a corner of its container. */
export function DebugPanel({ grid, position }: { grid: PixelGridHandle | null; position: DebugPosition }) {
  const ref = useRef<HTMLPreElement | null>(null);
  useEffect(() => {
    if (!grid) return undefined;
    const update = (): void => {
      if (!ref.current) return;
      const { fps, drawing, cells, active, ripples } = grid.getStats();
      const step = grid.getStep();
      ref.current.textContent = [
        `fps      ${fps}`,
        `drawing  ${drawing}`,
        `cells    ${active} / ${cells}`,
        `ripples  ${ripples}`,
        ...(step >= 0 ? [`step     ${step + 1}`] : [])
      ].join("\n");
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [grid]);

  const [vertical, horizontal] = position.split("-");
  return <pre ref={ref} aria-hidden="true" data-kinepix-debug="" style={{ ...baseStyle, [vertical]: 10, [horizontal]: 10 }} />;
}
