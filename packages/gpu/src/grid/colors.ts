let probe: CanvasRenderingContext2D | null = null;
const known = new Map<string, readonly number[]>();
const MAX_KNOWN = 4096;

/** Reads any CSS color as red, green, blue and alpha bytes, by drawing it. */
export function readColor(css: string): readonly number[] {
  let rgba = known.get(css);
  if (!rgba) {
    if (!probe) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      probe = canvas.getContext("2d", { willReadFrequently: true });
      if (!probe) throw new Error("Colors cannot be read without a 2D canvas context.");
    }
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#000";
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    rgba = Array.from(probe.getImageData(0, 0, 1, 1).data);
    if (known.size >= MAX_KNOWN) known.clear();
    known.set(css, rgba);
  }
  return rgba;
}
