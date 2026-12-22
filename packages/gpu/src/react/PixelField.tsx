import { forwardRef, useImperativeHandle, type CSSProperties, type ReactNode } from "react";
import type { PixelField as PixelFieldInstance } from "@kinepix/gpu";
import { usePixelField, type UsePixelFieldOptions } from "./usePixelField";

export interface PixelFieldProps extends UsePixelFieldOptions {
  /** Shown instead of the canvas when the field cannot start, for example without WebGL2. */
  fallback?: ReactNode;
  className?: string;
  /** The canvas fills its container by default. */
  style?: CSSProperties;
  /** Describes the canvas. Without it the canvas is decorative and hidden from assistive technology. */
  "aria-label"?: string;
}

const baseStyle: CSSProperties = { display: "block", width: "100%", height: "100%", pointerEvents: "none" };

/** Canvas where the same pixels travel between shapes. `ref` gives access to the field. */
export const PixelField = forwardRef<PixelFieldInstance | null, PixelFieldProps>(function PixelField(
  { fallback = null, className, style, "aria-label": label, ...options },
  ref
) {
  const { canvasRef, field, error } = usePixelField(options);
  useImperativeHandle<PixelFieldInstance | null, PixelFieldInstance | null>(ref, () => field, [field]);

  if (error) return <>{fallback}</>;
  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ ...baseStyle, ...style }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
});
