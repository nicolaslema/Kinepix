import type { Shape, ShapeContext, ShapeMotion } from "../types";
import { ShapeBuilder } from "./pack";

/** Creates a shape from a function that adds its points, such as a surface or a field. */
export function shapeFromFunction(
  fill: (builder: ShapeBuilder, context: ShapeContext) => void,
  motion?: ShapeMotion
): Shape {
  return {
    motion,
    build(context) {
      const builder = new ShapeBuilder(context);
      fill(builder, context);
      return builder.pack();
    }
  };
}
