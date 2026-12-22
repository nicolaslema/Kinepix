import type { Rgb, Shape, ShapeContext, ShapeMotion } from "../types";
import { drain, ShapeBuilder } from "./pack";

/** A generator can `yield` between parts of the work, so that big shapes do not block the page. */
export type FillShape = (builder: ShapeBuilder, context: ShapeContext) => void | Generator<void, void>;

/** Creates a shape from a function that adds its points one by one. */
export function shapeFromFunction(fill: FillShape, motion?: ShapeMotion): Shape {
  function* buildSteps(context: ShapeContext) {
    const builder = new ShapeBuilder(context);
    const steps = fill(builder, context);
    if (steps) yield* steps;
    yield;
    return yield* builder.packSteps();
  }
  return {
    motion,
    buildSteps,
    build: (context) => drain(buildSteps(context))
  };
}

export interface FieldCell {
  /** Horizontal and vertical position, from 0 to 1. */
  u: number;
  v: number;
  /** Size of a cell in the same units: `1 / columns` and `1 / rows`. */
  du: number;
  dv: number;
}

export interface FieldPoint {
  x: number;
  y: number;
  z: number;
  size: number;
  color: Rgb;
}

export interface FieldShapeOptions {
  /** Places one cell of the surface. */
  sample: (cell: FieldCell, context: ShapeContext) => FieldPoint;
  /** Columns per row. Default: the aspect of the canvas. */
  ratio?: number;
  motion?: ShapeMotion;
}

/** Surface made of a regular grid of cells, such as a sea, a terrain or a sphere. */
export function fieldShape({ sample, ratio, motion }: FieldShapeOptions): Shape {
  return shapeFromFunction(function* (builder, context) {
    const rows = Math.max(1, Math.round(Math.sqrt(context.count / (ratio ?? context.aspect))));
    const columns = Math.max(1, Math.floor(context.count / rows));
    const cell: FieldCell = { u: 0, v: 0, du: 1 / columns, dv: 1 / rows };
    for (let row = 0; row < rows; row++) {
      cell.v = (row + 0.5) / rows;
      for (let column = 0; column < columns; column++) {
        cell.u = (column + 0.5) / columns;
        const { x, y, z, size, color } = sample(cell, context);
        builder.add(x, y, z, size, color);
      }
      if (row % 16 === 15) yield;
    }
  }, motion);
}
