import { type EnginePointerSource } from "@kinepix/core";
import { HoverInfluence } from "../../../influences/HoverInfluence";
import { InfluenceManager } from "../../../influences/InfluenceManager";
import { OrganicNoiseInfluence } from "../../../influences/OrganicNoiseInfluence";
import { PixelGridConfig, PixelGridInfluenceOptions, ResolvedPixelGridConfig } from "../types";

interface SetupBaseInfluencesParams {
  engine: EnginePointerSource;
  width: number;
  height: number;
  config: Pick<PixelGridConfig, "breathSpeed">;
  options: PixelGridInfluenceOptions;
  hoverEffects: ResolvedPixelGridConfig["hoverEffects"];
  organicNoise: ResolvedPixelGridConfig["organicNoise"];
  organicNoiseLayers: ResolvedPixelGridConfig["organicNoiseLayers"];
  influenceManager: InfluenceManager;
}

export interface BaseInfluences {
  hover: HoverInfluence | null;
  /** `organicNoise` first, then one per layer. Null when it is off. */
  noises: Array<OrganicNoiseInfluence | null>;
}

/** With `previous`, replaces those influences and keeps the clock of each noise. */
export function setupBaseInfluences(
  params: SetupBaseInfluencesParams,
  previous?: BaseInfluences
): BaseInfluences {
  const { influenceManager, engine, hoverEffects } = params;
  if (previous) {
    for (const influence of [previous.hover, ...previous.noises]) {
      if (influence) influenceManager.remove(influence);
    }
  }

  const hover = params.options.hover && hoverEffects.mode === "classic"
    ? new HoverInfluence(engine, hoverEffects.radius, params.config.breathSpeed, hoverEffects.strength)
    : null;

  const createNoise = (layer: ResolvedPixelGridConfig["organicNoise"], enabled: boolean) =>
    enabled
      ? new OrganicNoiseInfluence(
          params.width * 0.5,
          params.height * 0.5,
          layer.radius,
          layer.strength,
          layer.speed,
          layer.pattern,
          layer.scale,
          layer.position,
          layer.falloff,
          layer.seed,
          engine
        )
      : null;
  const noises = [
    createNoise(params.organicNoise, params.options.organic || params.organicNoise.enabled),
    ...params.organicNoiseLayers.map((layer) => createNoise(layer, layer.enabled))
  ];
  noises.forEach((noise, i) => {
    const before = previous?.noises[i];
    if (noise && before) noise.continueFrom(before);
  });

  for (const influence of [hover, ...noises]) {
    if (influence) influenceManager.add(influence);
  }
  return { hover, noises };
}
