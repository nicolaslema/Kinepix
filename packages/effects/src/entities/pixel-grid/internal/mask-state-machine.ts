import { InfluenceManager } from "../../../influences/InfluenceManager";
import { BlendMode } from "../../../influences/Influence";
import { MaskInfluence } from "../../../influences/Masks/MaskInfluence";
import { InitialMask, ResolvedPixelGridConfig } from "../types";
import { createMaskRegistry, RuntimeMaskRegistryEntry } from "./mask-registry";
import { TimelineTransitionMaskInfluence } from "./timeline-transition-mask";
import { TravelMask, TravelTransition } from "./travel";
/** Enough for one part of the preparation per frame, also at 45 steps per second. */
const PREPARE_MS = 200;
/** Closer than this to a step, a position is that step. */
const STEP_MARGIN = 1e-4;

type TimelinePhase = "hold" | "transition";

export interface MaskStateMachine {
  imageMask: MaskInfluence | null;
  textMask: MaskInfluence | null;
  morphMask: MaskInfluence | null;
  /** Set during a `"travel"` transition. */
  readonly travel: TravelTransition | null;
  update(delta: number): void;
  play(): void;
  pause(): void;
  reset(): void;
  isPlaying(): boolean;
  /** Call after moving or regenerating masks, so a transition in progress picks it up. */
  refreshTransition(): void;
  getCurrentStepIndex(): number;
  /** Goes to a step, with the transition of the current one unless `animate` is false. */
  goTo(stepIndex: number, animate: boolean): void;
  /** Stops at a position: 1.5 is halfway between the second step and the third. */
  seek(position: number): void;
  /** Where the sequence is, to continue it in another state machine through `resume`. */
  getProgress(): MaskProgress;
  /** Takes every mask out of the influence manager. */
  dispose(): void;
}

export interface MaskProgress {
  stepIndex: number;
  /** Time spent in the current step, or in the transition that leaves it. */
  elapsedMs: number;
  playing: boolean;
  /** Step the transition goes to, or null outside a transition. */
  targetStepIndex: number | null;
}

interface CreateMaskStateMachineParams {
  /** Distance between cells. */
  gap?: number;
  influenceManager: InfluenceManager;
  maskTimeline: ResolvedPixelGridConfig["maskTimeline"];
  initialMask: InitialMask;
  imageMasks: RuntimeMaskRegistryEntry[];
  textMasks: RuntimeMaskRegistryEntry[];
  resume?: MaskProgress;
  createTravel?(from: TravelMask[], to: TravelMask[], durationMs: number, seed: number): TravelTransition;
}

export function createMaskStateMachine(
  params: CreateMaskStateMachineParams
): MaskStateMachine {
  const { influenceManager } = params;
  const registry = createMaskRegistry({
    imageMasks: params.imageMasks,
    textMasks: params.textMasks
  });

  let imageMask: MaskInfluence | null = null;
  let textMask: MaskInfluence | null = null;
  let morphMask: TimelineTransitionMaskInfluence | TravelTransition | null = null;
  let activeMasks: TravelMask[] = [];
  let phase: TimelinePhase = "hold";
  let currentMask: RuntimeMaskRegistryEntry | null = null;
  let transitionTargetMasks: RuntimeMaskRegistryEntry[] = [];
  let transitionTargetStepIndex = -1;
  let currentStepIndex = -1;
  let stateTimer = 0;
  let playing = false;
  /** A transition asked for by hand runs also while the sequence is stopped. */
  let running = false;

  const setActiveTypeMasks = (...entries: Array<RuntimeMaskRegistryEntry | null>) => {
    imageMask = null;
    textMask = null;

    for (const entry of entries) {
      if (!entry) continue;
      if (entry.type === "image" && imageMask === null) {
        imageMask = entry.influence;
      } else if (entry.type === "text" && textMask === null) {
        textMask = entry.influence;
      }
    }
  };

  const removeAllMaskInfluences = () => {
    for (const entry of registry.getAll()) {
      influenceManager.remove(entry.influence);
    }
    if (morphMask) {
      influenceManager.remove(morphMask);
    }
    setActiveTypeMasks();
  };

  const setActiveMasks = (masks: RuntimeMaskRegistryEntry[], restartReveal = true) => {
    for (const entry of registry.getAll()) {
      influenceManager.remove(entry.influence);
    }

    for (const mask of masks) {
      influenceManager.add(mask.influence);
      if (restartReveal) resetMaskRevealIfSupported(mask.influence);
    }
    activeMasks = masks.map(({ influence }) => ({ influence, blendMode: influence.blendMode }));

    setActiveTypeMasks(...masks);
  };

  const getCurrentStepTransition = () => {
    if (currentStepIndex < 0) return null;
    return params.maskTimeline.steps[currentStepIndex]?.transition ?? null;
  };

  const getNextStepIndex = (): number | null => {
    if (params.maskTimeline.steps.length === 0) return null;
    const nextIndex = currentStepIndex + 1;
    if (nextIndex < params.maskTimeline.steps.length) {
      return nextIndex;
    }
    if (!params.maskTimeline.loop) return null;
    return 0;
  };

  const removeMorph = () => {
    if (morphMask) influenceManager.remove(morphMask);
    morphMask = null;
    running = false;
  };

  const isComboStep = (stepIndex: number): boolean =>
    (params.maskTimeline.steps[stepIndex]?.maskRefs?.length ?? 0) > 0;

  /**
   * The masks of a step: one, or up to one image and one text in a combo step (`maskRefs`).
   * Blend modes only apply inside a combo; any other step uses "max".
   */
  const readMasksForStep = (stepIndex: number): Array<{ entry: RuntimeMaskRegistryEntry; blendMode: BlendMode }> => {
    const step = params.maskTimeline.steps[stepIndex];
    if (!step) return [];
    const refs = step.maskRefs?.length
      ? step.maskRefs.map((ref) => ({ entry: registry.resolve(ref, ref.type), blendMode: ref.blendMode ?? "max" }))
      : [{ entry: registry.resolve(step.maskRef, step.mask), blendMode: "max" as const }];
    return refs.flatMap(({ entry, blendMode }) => (entry ? [{ entry, blendMode }] : []));
  };

  const resolveMasksForStep = (stepIndex: number): RuntimeMaskRegistryEntry[] =>
    readMasksForStep(stepIndex).map(({ entry, blendMode }) => {
      entry.influence.blendMode = blendMode;
      return entry;
    });

  /** The travel out of the current step, ready before its time so that no frame is late. */
  let upcoming: { travel: TravelTransition; stepIndex: number } | null = null;

  const createTravelTo = (stepIndex: number): TravelTransition | null => {
    const leaving = getCurrentStepTransition();
    if (leaving?.mode !== "travel" || !params.createTravel) return null;
    const to = readMasksForStep(stepIndex).map(({ entry, blendMode }) => ({ influence: entry.influence, blendMode }));
    return params.createTravel(activeMasks, to, leaving.durationMs, leaving.seed);
  };

  const finalizeTransition = () => {
    removeMorph();

    currentMask = transitionTargetMasks[0] ?? null;
    currentStepIndex = transitionTargetStepIndex;
    setActiveMasks(transitionTargetMasks);
    phase = "hold";
    transitionTargetMasks = [];
    transitionTargetStepIndex = -1;
    stateTimer = 0;
  };

  const startTransitionToStep = (nextStepIndex: number) => {
    const nextStep = params.maskTimeline.steps[nextStepIndex];
    if (!nextStep) {
      playing = false;
      return;
    }

    const resolvedMasks = resolveMasksForStep(nextStepIndex);

    const travel = upcoming?.stepIndex === nextStepIndex ? upcoming.travel : createTravelTo(nextStepIndex);
    upcoming = null;
    if (travel) {
      travel.finishPreparing();
      for (const entry of registry.getAll()) influenceManager.remove(entry.influence);
      morphMask = travel;
      phase = "transition";
      transitionTargetMasks = resolvedMasks;
      transitionTargetStepIndex = nextStepIndex;
      setActiveTypeMasks(); // the travel stands for both masks
      stateTimer = 0;
      return;
    }

    // Combo steps (either the one we're leaving or the one we're entering) always
    // hard-cut -- no morph/fade/dissolve support for simultaneous multi-mask activation.
    // This must be checked first, before the currentMask===null/same-id/no-transition
    // fallbacks below, since those compare against currentMask (only ever the *primary*
    // of a possibly-2-mask combo) and could otherwise spuriously match and silently drop
    // the secondary mask without any fade.
    const leavingCombo = currentStepIndex >= 0 && isComboStep(currentStepIndex);
    if (isComboStep(nextStepIndex) || leavingCombo || resolvedMasks.length !== 1) {
      currentStepIndex = nextStepIndex;
      stateTimer = 0;
      currentMask = resolvedMasks[0] ?? null;
      setActiveMasks(resolvedMasks);
      return;
    }

    const nextMask = resolvedMasks[0];

    if (currentMask === null) {
      currentMask = nextMask;
      currentStepIndex = nextStepIndex;
      setActiveMasks([currentMask]);
      stateTimer = 0;
      return;
    }

    if (nextMask.id === currentMask.id) {
      currentMask = nextMask;
      currentStepIndex = nextStepIndex;
      setActiveMasks([currentMask]);
      stateTimer = 0;
      return;
    }

    const fromMask = currentMask.influence;
    const toMask = nextMask.influence;
    const transition = getCurrentStepTransition();

    if (!fromMask || !toMask || !transition) {
      currentMask = nextMask;
      currentStepIndex = nextStepIndex;
      setActiveMasks([currentMask]);
      stateTimer = 0;
      return;
    }

    for (const entry of registry.getAll()) {
      influenceManager.remove(entry.influence);
    }

    morphMask = new TimelineTransitionMaskInfluence(
      fromMask,
      toMask,
      transition.durationMs,
      transition.mode,
      transition.seed,
      params.gap
    );
    morphMask.isRunning = () => playing || running;
    influenceManager.add(morphMask);
    phase = "transition";
    transitionTargetMasks = [nextMask];
    transitionTargetStepIndex = nextStepIndex;
    setActiveTypeMasks(currentMask, nextMask);
    stateTimer = 0;
  };

  const reset = (restartReveal = true) => {
    removeAllMaskInfluences();
    upcoming = null;

    phase = "hold";
    transitionTargetMasks = [];
    transitionTargetStepIndex = -1;
    stateTimer = 0;
    currentStepIndex = -1;
    currentMask = null;
    morphMask = null;
    running = false;

    if (params.maskTimeline.enabled && params.maskTimeline.steps.length > 0) {
      currentStepIndex = params.maskTimeline.initialStep;
      let initialMasks = resolveMasksForStep(currentStepIndex);
      if (initialMasks.length === 0) {
        const fallback = registry.resolve(null, params.initialMask);
        if (fallback) fallback.influence.blendMode = "max";
        initialMasks = fallback ? [fallback] : [];
      }
      currentMask = initialMasks[0] ?? null;
      setActiveMasks(initialMasks, restartReveal);
      playing = params.maskTimeline.autoplay;
      return;
    }

    const fallback = registry.resolve(null, params.initialMask);
    if (fallback) fallback.influence.blendMode = "max";
    currentMask = fallback;
    setActiveMasks(fallback ? [fallback] : [], restartReveal);
    playing = false;
  };

  const resume = (progress: MaskProgress) => {
    reset(false);
    const { steps } = params.maskTimeline;
    if (!params.maskTimeline.enabled || progress.stepIndex < 0 || progress.stepIndex >= steps.length) return;
    const masks = resolveMasksForStep(progress.stepIndex);
    if (masks.length === 0) return;

    currentStepIndex = progress.stepIndex;
    currentMask = masks[0];
    setActiveMasks(masks, false);
    playing = progress.playing;

    const target = progress.targetStepIndex;
    if (target === null) {
      stateTimer = progress.elapsedMs;
    } else if (target < steps.length) {
      startTransitionToStep(target);
      if (morphMask) {
        if (morphMask instanceof TravelTransition) morphMask.resume(progress.elapsedMs);
        else morphMask.seek(progress.elapsedMs);
        stateTimer = progress.elapsedMs;
      }
    }
  };

  const play = () => {
    if (!params.maskTimeline.enabled) return;
    if (params.maskTimeline.steps.length === 0) return;
    playing = true;
  };

  const pause = () => {
    playing = false;
    running = false;
  };

  /** Without a transition, or from the middle of one. */
  const showStep = (stepIndex: number) => {
    removeMorph();
    upcoming = null;
    phase = "hold";
    transitionTargetMasks = [];
    transitionTargetStepIndex = -1;
    const masks = resolveMasksForStep(stepIndex);
    currentStepIndex = stepIndex;
    currentMask = masks[0] ?? null;
    setActiveMasks(masks);
    stateTimer = 0;
  };

  /** False when the change between both steps is a cut. */
  const canBlend = (from: number, to: number): boolean => {
    const { steps } = params.maskTimeline;
    if (steps[from]?.transition?.mode === "travel" && params.createTravel) return true;
    if (!steps[from]?.transition || isComboStep(from) || isComboStep(to)) return false;
    const [a, b] = [from, to].map(readMasksForStep);
    return a.length === 1 && b.length === 1 && a[0].entry.id !== b[0].entry.id;
  };

  const goTo = (stepIndex: number, animate: boolean) => {
    const { enabled, steps } = params.maskTimeline;
    if (!enabled || !Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= steps.length) return;
    if (phase === "transition") finalizeTransition();
    if (stepIndex === currentStepIndex) return;
    if (!animate || !canBlend(currentStepIndex, stepIndex)) {
      showStep(stepIndex);
      return;
    }
    upcoming = null;
    startTransitionToStep(stepIndex);
    running = true;
  };

  const settleAt = (stepIndex: number) => {
    if (phase === "transition") {
      if (transitionTargetStepIndex === stepIndex) {
        morphMask?.seek(getCurrentStepTransition()?.durationMs ?? 0);
        finalizeTransition();
        return;
      }
      if (currentStepIndex === stepIndex) morphMask?.seek(0);
      showStep(stepIndex);
    } else if (currentStepIndex !== stepIndex) showStep(stepIndex);
  };

  const seek = (position: number) => {
    const { enabled, steps } = params.maskTimeline;
    if (!enabled || steps.length === 0 || !Number.isFinite(position)) return;
    pause();
    const place = Math.max(0, Math.min(steps.length - 1, position));
    const from = Math.floor(place + STEP_MARGIN);
    const share = place - from;
    if (share <= STEP_MARGIN) {
      settleAt(from);
      return;
    }
    if (!canBlend(from, from + 1)) {
      settleAt(Math.round(place));
      return;
    }
    const { durationMs } = steps[from].transition;
    const time = share * durationMs;
    if (phase !== "transition" || currentStepIndex !== from || transitionTargetStepIndex !== from + 1) {
      const shown = phase === "hold" ? currentStepIndex : -1;
      settleAt(from);
      startTransitionToStep(from + 1);
      // The pixels leave from what is on screen, unless it is another step
      if (shown !== from && morphMask instanceof TravelTransition) {
        morphMask.resume(shown === from + 1 ? durationMs : time);
      }
    }
    stateTimer = time;
    morphMask?.seek(time);
  };

  const update = (delta: number) => {
    if (!params.maskTimeline.enabled) return;
    if (!playing && !running) return;
    if (params.maskTimeline.steps.length === 0) return;

    if (phase === "transition") {
      stateTimer += delta;
      // The other transitions are influences, which the manager updates
      if (morphMask instanceof TravelTransition) morphMask.update(delta);
      if (morphMask && !morphMask.isAlive()) {
        finalizeTransition();
      }
      return;
    }

    stateTimer += delta;
    const holdMs = params.maskTimeline.steps[currentStepIndex]?.holdMs ?? 0;
    const nextStepIndex = getNextStepIndex();
    if (stateTimer < holdMs) {
      if (nextStepIndex !== null && holdMs - stateTimer <= PREPARE_MS) {
        if (!upcoming) {
          const travel = createTravelTo(nextStepIndex);
          upcoming = travel && { travel, stepIndex: nextStepIndex };
        }
        upcoming?.travel.prepareNext();
      }
      return;
    }

    if (nextStepIndex === null) {
      playing = false;
      return;
    }

    startTransitionToStep(nextStepIndex);
  };

  if (params.resume) resume(params.resume);
  else reset();

  return {
    get imageMask() {
      return imageMask;
    },
    get textMask() {
      return textMask;
    },
    get morphMask() {
      return morphMask;
    },
    get travel() {
      return morphMask instanceof TravelTransition ? morphMask : null;
    },
    update,
    play,
    pause,
    goTo,
    seek,
    reset: () => reset(),
    refreshTransition() {
      upcoming = null;
      morphMask?.refresh();
    },
    isPlaying() {
      return playing;
    },
    getProgress() {
      return {
        stepIndex: currentStepIndex,
        elapsedMs: stateTimer,
        playing,
        targetStepIndex: phase === "transition" ? transitionTargetStepIndex : null
      };
    },
    dispose: removeAllMaskInfluences,
    getCurrentStepIndex() {
      return currentStepIndex;
    }
  };
}

function resetMaskRevealIfSupported(mask: MaskInfluence): void {
  if ("resetReveal" in mask) {
    const resettable = mask as unknown as { resetReveal?: () => void };
    resettable.resetReveal?.();
  }
}
