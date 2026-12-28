import { forwardRef, useImperativeHandle, type CSSProperties, type ReactNode } from "react";
import { DebugPanel, type DebugPosition } from "./DebugPanel";
import { getGridLabel, type PixelGridHandle } from "kinepix";
import { usePixelGrid, type UsePixelGridOptions } from "./usePixelGrid";

export interface PixelGridProps extends Omit<UsePixelGridOptions, "label"> {
  /** Shown over the grid, like in any `div`. Its buttons and links keep working. */
  children?: ReactNode;
  className?: string;
  /** Style of the container, which fills its parent by default. */
  style?: CSSProperties;
  id?: string;
  /**
   * Describes the canvas to assistive technology. By default it is the `text`, or the texts of
   * the `sequence`, and without them the canvas is hidden. Use `""` if it is only decoration.
   */
  "aria-label"?: string;
  /** Shows live numbers in a corner. `true` is the top left one. */
  debug?: boolean | DebugPosition;
}

// The canvas goes behind the content with a negative z-index, and `isolation` keeps it over the
// container's own background. This way the content needs no wrapper or styles.
const containerStyle: CSSProperties = { position: "relative", isolation: "isolate", width: "100%", height: "100%" };
const canvasStyle: CSSProperties = {
  position: "absolute", inset: 0, zIndex: -1, display: "block", width: "100%", height: "100%",
  borderRadius: "inherit", pointerEvents: "none"
};

/** An interactive grid of pixels that fills its container. `ref` sends ripples and controls the sequence. */
export const PixelGrid = forwardRef<PixelGridHandle | null, PixelGridProps>(function PixelGrid(
  { children, className, style, id, "aria-label": ownLabel, debug = false, ...options },
  ref
) {
  const { canvasRef, grid } = usePixelGrid(options);
  const label = getGridLabel({ ...options, label: ownLabel });
  useImperativeHandle<PixelGridHandle | null, PixelGridHandle | null>(ref, () => grid, [grid]);

  return (
    <div id={id} className={className} style={{ ...containerStyle, ...style }}>
      <canvas
        ref={canvasRef}
        style={canvasStyle}
        role={label ? "img" : undefined}
        aria-label={label || undefined}
        aria-hidden={label ? undefined : true}
      />
      {children}
      {debug && <DebugPanel grid={grid} position={debug === true ? "top-left" : debug} />}
    </div>
  );
});
