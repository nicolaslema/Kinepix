import { ImageMaskInfluence } from "../../../influences/Masks/ImageMaskInfluence";
import { TextMaskInfluence } from "../../../influences/Masks/TextMaskInfluence";
import {
  PixelGridMaskErrorEvent,
  ResolvedPixelGridImageMaskConfig,
  ResolvedPixelGridTextMaskConfig
} from "../types";
import { isEqual } from "../../../utils/is-equal";

interface MaskConfigs {
  imageMasks: ResolvedPixelGridImageMaskConfig[];
  textMasks: ResolvedPixelGridTextMaskConfig[];
}

interface GridPlace {
  /** Size of the canvas. */
  width: number;
  height: number;
  gap: number;
  /** Extra space of the grid around the canvas. */
  margin: readonly [number, number];
}

interface MaskSetParams {
  masks: MaskConfigs;
  place: GridPlace;
  onMaskError?: (event: PixelGridMaskErrorEvent) => void;
  /** A text was drawn again because its font finished loading. */
  onTextRegenerate(): void;
}

interface Entry<Type, Config, Mask> {
  id: string;
  type: Type;
  config: Config;
  influence: Mask;
}

type ImageEntry = Entry<"image", ResolvedPixelGridImageMaskConfig, ImageMaskInfluence>;
type TextEntry = Entry<"text", ResolvedPixelGridTextMaskConfig, TextMaskInfluence>;

export interface MaskSet {
  readonly imageMasks: ImageEntry[];
  readonly textMasks: TextEntry[];
  /** Applies new options, keeping loaded images. Returns whether masks were added or removed. */
  setMasks(masks: MaskConfigs, place: GridPlace): boolean;
  /** Moves masks without an explicit center to the middle of the grid. */
  setPlace(place: GridPlace): void;
  dispose(): void;
}

const imageOptions = (mask: ResolvedPixelGridImageMaskConfig, gap: number) => ({
  scale: mask.scale ?? 3,
  fit: mask.fit,
  sampleMode: mask.sampleMode ?? "invert",
  strength: mask.strength ?? 1.5,
  threshold: mask.threshold,
  blurRadius: mask.blurRadius,
  dithering: mask.dithering,
  gap: mask.gap ?? gap
});

const textOptions = (mask: ResolvedPixelGridTextMaskConfig) => ({
  font: mask.font ?? "bold 160px Arial",
  strength: mask.strength ?? 0.9,
  blurRadius: mask.blurRadius ?? 2,
  reveal: mask.reveal,
  fit: mask.fit
});

export function createMaskSet(params: MaskSetParams): MaskSet {
  let { place } = params;
  let imageMasks: ImageEntry[] = [];
  let textMasks: TextEntry[] = [];

  const centerOf = (mask: { centerX?: number; centerY?: number }): [number, number] => [
    (mask.centerX ?? place.width * 0.5) + place.margin[0],
    (mask.centerY ?? place.height * 0.5) + place.margin[1]
  ];

  const createImage = (mask: ResolvedPixelGridImageMaskConfig): ImageEntry => ({
    id: mask.id,
    type: "image",
    config: mask,
    influence: new ImageMaskInfluence(mask.src, ...centerOf(mask), {
      ...imageOptions(mask, place.gap),
      area: place,
      onError: (reason) => params.onMaskError?.({ maskId: mask.id, src: mask.src, reason })
    })
  });

  const createText = (mask: ResolvedPixelGridTextMaskConfig): TextEntry => ({
    id: mask.id,
    type: "text",
    config: mask,
    influence: new TextMaskInfluence(mask.text, ...centerOf(mask), {
      ...textOptions(mask),
      area: place,
      onRegenerate: params.onTextRegenerate
    })
  });

  const setPlace = (next: GridPlace): void => {
    place = next;
    for (const { config, influence } of imageMasks) {
      influence.setArea(place);
      influence.setCenter(...centerOf(config));
      influence.setGap(config.gap ?? place.gap);
    }
    for (const { config, influence } of textMasks) {
      influence.setArea(place);
      influence.setCenter(...centerOf(config));
    }
  };

  const setMasks = (masks: MaskConfigs, nextPlace: GridPlace): boolean => {
    place = nextPlace;
    const previousImages = imageMasks;
    const previousTexts = textMasks;

    imageMasks = masks.imageMasks.map((mask) => {
      const entry = previousImages.find(({ id, config }) => id === mask.id && config.src === mask.src);
      if (!entry) return createImage(mask);
      if (!isEqual(entry.config, mask)) {
        entry.influence.setOptions(imageOptions(mask, place.gap));
        entry.config = mask;
      }
      return entry;
    });
    textMasks = masks.textMasks.map((mask) => {
      const entry = previousTexts.find(({ id }) => id === mask.id);
      if (!entry) return createText(mask);
      if (!isEqual(entry.config, mask)) {
        entry.influence.setOptions(mask.text, textOptions(mask));
        entry.config = mask;
      }
      return entry;
    });
    setPlace(nextPlace);

    for (const entry of previousTexts) {
      if (!textMasks.includes(entry)) entry.influence.dispose();
    }
    const sameEntries = (a: unknown[], b: unknown[]): boolean =>
      a.length === b.length && a.every((entry, i) => entry === b[i]);
    return !sameEntries(previousImages, imageMasks) || !sameEntries(previousTexts, textMasks);
  };

  imageMasks = params.masks.imageMasks.map(createImage);
  textMasks = params.masks.textMasks.map(createText);

  return {
    get imageMasks() {
      return imageMasks;
    },
    get textMasks() {
      return textMasks;
    },
    setMasks,
    setPlace,
    dispose() {
      for (const { influence } of textMasks) influence.dispose();
    }
  };
}
