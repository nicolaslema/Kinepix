export { createPixelField } from "./PixelField";
export { ShapeBuilder } from "./shapes/pack";
export {
  fieldShape,
  shapeFromFunction,
  type FieldCell,
  type FieldPoint,
  type FieldShapeOptions,
  type FillShape
} from "./shapes/fromFunction";
export { imageShape, type ImageShapeOptions } from "./shapes/image";
export { textShape, type TextShapeOptions } from "./shapes/text";
export { voxelFit, voxelShape, type VoxelShapeOptions } from "./shapes/voxels";
export { createGridDrawer, type GridCells, type GridDrawer, type GridDrawerOptions, type GridFrame, type GridProjection } from "./grid/drawer";
export { CAMERA_DISTANCE } from "./camera";
export type {
  PixelField,
  PixelFieldOptions,
  PixelFieldStats,
  Rgb,
  Shape,
  ShapeContext,
  ShapeMotion,
  ShapePoints,
  Vec2
} from "./types";
