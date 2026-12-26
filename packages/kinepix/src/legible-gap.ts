import type { PixelGridConfig, PixelGridTextMaskConfig } from "@kinepix/effects";

/** Wider canvases have room for any text, so there the gap is the one that was asked for. */
const NARROW = 600;
/** With fewer cells, letters cannot be told apart. */
const CELLS_PER_LETTER = 10;
const SMALLEST_GAP = 4;

let probe: CanvasRenderingContext2D | null | undefined;

/** Width of a text on the canvas, in pixels. Until its web font loads, the one of the fallback font. */
function measureText(mask: PixelGridTextMaskConfig, width: number, height: number): number {
  probe ??= document.createElement("canvas").getContext("2d");
  if (!probe) return Infinity;
  const { text = "", fontWeight = "bold", fontSize = 160, fontFamily = "Arial", fit } = mask;
  probe.font = mask.font ?? `${fontWeight} ${fontSize}px ${fontFamily}`;
  const measured = probe.measureText(text);
  if (!fit) return measured.width;
  const tall = measured.actualBoundingBoxAscent + measured.actualBoundingBoxDescent;
  return measured.width * fit * Math.min(width / measured.width, height / tall);
}

/** The gap of a grid, or a smaller one if its texts could not be read on a narrow canvas. */
export function getLegibleGap({ gap, textMask, maskTimeline }: PixelGridConfig, width: number, height: number): number {
  if (!(width > 0 && width < NARROW && height > 0) || gap <= SMALLEST_GAP) return gap;
  const texts = [textMask, ...(maskTimeline?.items ?? []).filter((item) => item.type === "text")];
  let result = gap;
  for (const mask of texts) {
    const letters = mask?.text?.replace(/\s/g, "").length ?? 0;
    if (!mask || letters === 0) continue;
    const legible = Math.floor(measureText(mask, width, height) / letters / CELLS_PER_LETTER);
    if (legible < result) result = Math.max(SMALLEST_GAP, legible);
  }
  return result;
}
