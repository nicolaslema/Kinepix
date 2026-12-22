"use strict";
var PE = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // .tmp-entry.ts
  var tmp_entry_exports = {};
  __export(tmp_entry_exports, {
    PixelEngine: () => PixelEngine,
    PixelGridEffect: () => PixelGridEffect
  });

  // packages/core/src/core/GameLoop.ts
  var GameLoop = class {
    constructor(frame, config) {
      this.frame = frame;
      this.running = false;
      this.frameId = null;
      this.lastTime = 0;
      this.accumulator = 0;
      this.fps = 0;
      this.frames = 0;
      this.fpsTimer = 0;
      this.loop = (currentTime) => {
        if (!this.running) return;
        let delta = currentTime - this.lastTime;
        this.lastTime = currentTime;
        if (delta > this.maxDelta) {
          delta = this.maxDelta;
        }
        const timeScale = this.resolveTimeScale();
        this.accumulator += delta * timeScale;
        let updateCount = 0;
        while (this.accumulator >= this.fixedTimeStep && updateCount < this.maxUpdatesPerFrame) {
          this.frame(this.fixedTimeStep);
          this.accumulator -= this.fixedTimeStep;
          updateCount++;
        }
        const alpha = this.fixedTimeStep > 0 ? Math.max(0, Math.min(1, this.accumulator / this.fixedTimeStep)) : 1;
        this.onRender?.(alpha, delta);
        this.calculateFPS(currentTime);
        this.frameId = requestAnimationFrame(this.loop);
      };
      this.fixedTimeStep = config?.fixedTimeStep ?? 1e3 / 60;
      this.maxDelta = config?.maxDelta ?? 250;
      this.maxUpdatesPerFrame = config?.maxUpdatesPerFrame ?? 240;
      this.onRender = config?.onRender;
      this.getTimeScale = config?.getTimeScale;
    }
    start() {
      if (this.running) return;
      this.running = true;
      this.lastTime = performance.now();
      this.fpsTimer = this.lastTime;
      this.frameId = requestAnimationFrame(this.loop);
    }
    stop() {
      if (!this.running) return;
      this.running = false;
      if (this.frameId !== null) {
        cancelAnimationFrame(this.frameId);
        this.frameId = null;
      }
    }
    calculateFPS(currentTime) {
      this.frames++;
      if (currentTime >= this.fpsTimer + 1e3) {
        this.fps = this.frames;
        this.frames = 0;
        this.fpsTimer = currentTime;
      }
    }
    resolveTimeScale() {
      const value = this.getTimeScale?.() ?? 1;
      if (!Number.isFinite(value)) return 1;
      if (value < 0) return 0;
      return value;
    }
    getFPS() {
      return this.fps;
    }
    isRunning() {
      return this.running;
    }
    getConfig() {
      return {
        fixedTimeStep: this.fixedTimeStep,
        maxDelta: this.maxDelta,
        maxUpdatesPerFrame: this.maxUpdatesPerFrame
      };
    }
  };

  // packages/core/src/renderers/Canvas2DRenderer.ts
  var Canvas2DRenderer = class {
    constructor(canvas) {
      this.canvas = canvas;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Canvas 2D not supported");
      }
      this.ctx = context;
    }
    clear(color = "black") {
      if (color === null || color === "transparent") {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        return;
      }
      this.ctx.fillStyle = color;
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    resize(width, height, dpr = 1) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.scale(dpr, dpr);
    }
    getContext() {
      return this.ctx;
    }
  };

  // packages/core/src/renderers/Renderer.ts
  var Renderer = class extends Canvas2DRenderer {
  };

  // packages/core/src/scene/Scene.ts
  var Scene = class {
    constructor() {
      this.entities = [];
    }
    add(entity) {
      if (this.entities.includes(entity)) return;
      this.entities.push(entity);
      this.sort();
      entity.onAdd();
    }
    remove(entity) {
      const index = this.entities.indexOf(entity);
      if (index === -1) return;
      this.entities.splice(index, 1);
      entity.onRemove();
    }
    sort() {
      this.entities.sort((a, b) => a.zIndex - b.zIndex);
    }
    update(deltaTime) {
      for (const entity of this.entities) {
        if (entity.active) {
          entity.update(deltaTime);
        }
      }
    }
    render(renderer, alpha = 1) {
      for (const entity of this.entities) {
        if (entity.active) {
          entity.render(renderer, alpha);
        }
      }
    }
    getEntities() {
      return this.entities;
    }
    destroy() {
      for (const entity of this.entities) {
        entity.onRemove();
        entity.onDestroy();
      }
      this.entities = [];
    }
  };

  // packages/core/src/input/InputSystem.ts
  var InputSystem = class _InputSystem {
    constructor(canvas) {
      this.canvas = canvas;
      this.mouse = {
        x: _InputSystem.OFFSCREEN_COORD,
        y: _InputSystem.OFFSCREEN_COORD,
        isDown: false,
        inside: false
      };
      this.handlePointerMove = (e) => {
        this.setPosition(e.clientX, e.clientY);
      };
      this.handlePointerEnter = (e) => {
        this.mouse.inside = true;
        this.setPosition(e.clientX, e.clientY);
      };
      this.handlePointerDown = (e) => {
        this.mouse.inside = true;
        this.mouse.isDown = true;
        this.setPosition(e.clientX, e.clientY);
      };
      this.handlePointerUp = (e) => {
        this.mouse.isDown = false;
        if (e.target === this.canvas || this.mouse.inside) {
          this.setPosition(e.clientX, e.clientY);
        }
      };
      this.handlePointerLeave = () => {
        this.resetPointerState();
      };
      this.handlePointerCancel = () => {
        this.resetPointerState();
      };
      this.handleMouseMove = (e) => {
        this.setPosition(e.clientX, e.clientY);
      };
      this.handleMouseDown = () => {
        this.mouse.isDown = true;
      };
      this.handleMouseUp = () => {
        this.mouse.isDown = false;
      };
      this.handleMouseLeave = () => {
        this.resetPointerState();
      };
      this.handleMouseEnter = () => {
        this.mouse.inside = true;
      };
      this.usePointerEvents = typeof PointerEvent !== "undefined";
      this.attach();
    }
    static {
      this.OFFSCREEN_COORD = -9999;
    }
    attach() {
      if (this.usePointerEvents) {
        this.canvas.addEventListener("pointermove", this.handlePointerMove);
        this.canvas.addEventListener("pointerenter", this.handlePointerEnter);
        this.canvas.addEventListener("pointerdown", this.handlePointerDown);
        this.canvas.addEventListener("pointerup", this.handlePointerUp);
        this.canvas.addEventListener("pointerleave", this.handlePointerLeave);
        this.canvas.addEventListener("pointercancel", this.handlePointerCancel);
        if (typeof window !== "undefined") {
          window.addEventListener("pointerup", this.handlePointerUp);
          window.addEventListener("pointercancel", this.handlePointerCancel);
        }
        return;
      }
      this.canvas.addEventListener("mousemove", this.handleMouseMove);
      this.canvas.addEventListener("mouseenter", this.handleMouseEnter);
      this.canvas.addEventListener("mousedown", this.handleMouseDown);
      this.canvas.addEventListener("mouseup", this.handleMouseUp);
      this.canvas.addEventListener("mouseleave", this.handleMouseLeave);
    }
    setPosition(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = clientX - rect.left;
      this.mouse.y = clientY - rect.top;
    }
    resetPointerState() {
      this.mouse.x = _InputSystem.OFFSCREEN_COORD;
      this.mouse.y = _InputSystem.OFFSCREEN_COORD;
      this.mouse.isDown = false;
      this.mouse.inside = false;
    }
    getMouse() {
      return this.mouse;
    }
    destroy() {
      if (this.usePointerEvents) {
        this.canvas.removeEventListener("pointermove", this.handlePointerMove);
        this.canvas.removeEventListener("pointerenter", this.handlePointerEnter);
        this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
        this.canvas.removeEventListener("pointerup", this.handlePointerUp);
        this.canvas.removeEventListener("pointerleave", this.handlePointerLeave);
        this.canvas.removeEventListener("pointercancel", this.handlePointerCancel);
        if (typeof window !== "undefined") {
          window.removeEventListener("pointerup", this.handlePointerUp);
          window.removeEventListener("pointercancel", this.handlePointerCancel);
        }
        return;
      }
      this.canvas.removeEventListener("mousemove", this.handleMouseMove);
      this.canvas.removeEventListener("mouseenter", this.handleMouseEnter);
      this.canvas.removeEventListener("mousedown", this.handleMouseDown);
      this.canvas.removeEventListener("mouseup", this.handleMouseUp);
      this.canvas.removeEventListener("mouseleave", this.handleMouseLeave);
    }
  };

  // packages/core/src/core/Time.ts
  var Time = class {
    constructor() {
      this.simulationDelta = 0;
      this.renderDelta = 0;
      this.delta = 0;
      this.unscaledDelta = 0;
      this.timeScale = 1;
      this.elapsed = 0;
    }
    update(deltaMs) {
      return this.updateSimulation(deltaMs);
    }
    updateSimulation(deltaMs) {
      this.simulationDelta = deltaMs;
      this.delta = deltaMs;
      this.elapsed += deltaMs;
      return this.delta;
    }
    updateRender(deltaMs) {
      this.renderDelta = deltaMs;
      this.unscaledDelta = deltaMs;
      return this.renderDelta;
    }
    get deltaSeconds() {
      return this.delta / 1e3;
    }
    get simulationDeltaSeconds() {
      return this.simulationDelta / 1e3;
    }
    get renderDeltaSeconds() {
      return this.renderDelta / 1e3;
    }
    get elapsedSeconds() {
      return this.elapsed / 1e3;
    }
  };

  // packages/core/src/core/Scheduler.ts
  var DEFAULT_PHASE = "update";
  var DEFAULT_PRIORITY = 0;
  var PHASES = [
    "preUpdate",
    "update",
    "postUpdate",
    "preRender",
    "render",
    "postRender"
  ];
  var Scheduler = class {
    constructor() {
      this.phaseTasks = {
        preUpdate: /* @__PURE__ */ new Map(),
        update: /* @__PURE__ */ new Map(),
        postUpdate: /* @__PURE__ */ new Map(),
        preRender: /* @__PURE__ */ new Map(),
        render: /* @__PURE__ */ new Map(),
        postRender: /* @__PURE__ */ new Map()
      };
      this.nextOrder = 0;
    }
    add(name, task, options) {
      const phase = options?.phase ?? DEFAULT_PHASE;
      const priority = options?.priority ?? DEFAULT_PRIORITY;
      const phaseMap = this.phaseTasks[phase];
      const existing = phaseMap.get(name);
      if (existing) {
        phaseMap.set(name, {
          ...existing,
          task,
          priority
        });
        return;
      }
      phaseMap.set(name, {
        name,
        task,
        priority,
        order: this.nextOrder++
      });
    }
    remove(name, phase) {
      if (phase) {
        this.phaseTasks[phase].delete(name);
        return;
      }
      for (const currentPhase of PHASES) {
        this.phaseTasks[currentPhase].delete(name);
      }
    }
    run(delta) {
      this.runPhase("update", delta, 1);
    }
    runPhase(phase, delta, alpha = 1) {
      const entries = [...this.phaseTasks[phase].values()];
      entries.sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.order - b.order;
      });
      for (const entry of entries) {
        entry.task(delta, alpha);
      }
    }
    clear(phase) {
      if (phase) {
        this.phaseTasks[phase].clear();
        return;
      }
      for (const currentPhase of PHASES) {
        this.phaseTasks[currentPhase].clear();
      }
    }
  };

  // packages/core/src/renderers/Camera2D.ts
  var Camera2D = class {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.zoom = 1;
    }
    apply(ctx) {
      ctx.setTransform(
        this.zoom,
        0,
        0,
        this.zoom,
        -this.x * this.zoom,
        -this.y * this.zoom
      );
    }
  };

  // packages/core/src/core/PixelEngine.ts
  var PixelEngine = class {
    constructor(options) {
      this.options = options;
      // ==============================
      // Mouse State (expuesto para influences)
      // ==============================
      this.mouse = {
        x: 0,
        y: 0,
        inside: false,
        down: false
      };
      const { canvas, width, height, rendererFactory, loop } = options;
      this.width = width;
      this.height = height;
      this.clearColor = options.clearColor ?? "black";
      this.quality = options.quality ?? "medium";
      this.loopTuning = resolveLoopTuning(this.quality, loop);
      this.dpr = Math.max(1, options.devicePixelRatio ?? window.devicePixelRatio ?? 1);
      this.renderer = rendererFactory ? rendererFactory(canvas) : new Renderer(canvas);
      this.scene = new Scene();
      this.input = new InputSystem(canvas);
      this.time = new Time();
      this.scheduler = new Scheduler();
      this.camera = new Camera2D();
      this.renderer.resize(width, height, this.dpr);
      this.loop = new GameLoop((deltaTime) => {
        this.update(deltaTime);
      }, {
        fixedTimeStep: this.loopTuning.fixedTimeStep,
        maxDelta: this.loopTuning.maxDelta,
        maxUpdatesPerFrame: this.loopTuning.maxUpdatesPerFrame,
        onRender: (alpha, renderDelta) => {
          this.render(alpha, renderDelta);
        },
        getTimeScale: () => this.time.timeScale
      });
    }
    // ==============================
    // Internal lifecycle
    // ==============================
    update(simulationDelta) {
      const fixedSimulationDelta = this.time.updateSimulation(simulationDelta);
      const mouse = this.input.getMouse();
      this.mouse.x = mouse.x;
      this.mouse.y = mouse.y;
      this.mouse.inside = mouse.inside;
      this.mouse.down = mouse.isDown;
      this.scheduler.runPhase("preUpdate", fixedSimulationDelta, 1);
      this.scheduler.runPhase("update", fixedSimulationDelta, 1);
      this.scene.update(fixedSimulationDelta);
      this.scheduler.runPhase("postUpdate", fixedSimulationDelta, 1);
    }
    render(alpha = 1, renderDelta = 0) {
      this.time.updateRender(renderDelta);
      const ctx = this.renderer.getContext();
      ctx.save();
      this.renderer.clear(this.clearColor);
      this.scheduler.runPhase("preRender", this.time.renderDelta, alpha);
      this.camera.apply(ctx);
      this.scheduler.runPhase("render", this.time.renderDelta, alpha);
      this.scene.render(this.renderer, alpha);
      this.scheduler.runPhase("postRender", this.time.renderDelta, alpha);
      ctx.restore();
    }
    // ==============================
    // Public API
    // ==============================
    start() {
      this.loop.start();
    }
    stop() {
      this.loop.stop();
    }
    destroy() {
      this.stop();
      this.scene.destroy();
      this.input.destroy();
      this.renderer.destroy?.();
    }
    // ==============================
    // Scene Management
    // ==============================
    addEntity(entity) {
      this.scene.add(entity);
    }
    removeEntity(entity) {
      this.scene.remove(entity);
    }
    getScene() {
      return this.scene;
    }
    // ==============================
    // Systems Access
    // ==============================
    getRenderer() {
      return this.renderer;
    }
    getInput() {
      return this.input;
    }
    getCamera() {
      return this.camera;
    }
    getTime() {
      return this.time;
    }
    getScheduler() {
      return this.scheduler;
    }
    getFPS() {
      return this.loop.getFPS();
    }
    isRunning() {
      return this.loop.isRunning();
    }
    resize(width, height) {
      this.width = width;
      this.height = height;
      this.renderer.resize(width, height, this.dpr);
    }
    getSize() {
      return {
        width: this.width,
        height: this.height
      };
    }
    setClearColor(color) {
      this.clearColor = color;
    }
    getClearColor() {
      return this.clearColor;
    }
    getQuality() {
      return this.quality;
    }
    getLoopTuning() {
      return this.loopTuning;
    }
  };
  function resolveLoopTuning(quality, loop) {
    const defaults = getQualityLoopDefaults(quality);
    return {
      fixedTimeStep: resolvePositiveNumber(loop?.fixedTimeStep, defaults.fixedTimeStep),
      maxDelta: resolvePositiveNumber(loop?.maxDelta, defaults.maxDelta),
      maxUpdatesPerFrame: resolvePositiveInteger(
        loop?.maxUpdatesPerFrame,
        defaults.maxUpdatesPerFrame
      )
    };
  }
  function getQualityLoopDefaults(quality) {
    if (quality === "low") {
      return {
        fixedTimeStep: 1e3 / 45,
        maxDelta: 200,
        maxUpdatesPerFrame: 120
      };
    }
    if (quality === "high") {
      return {
        fixedTimeStep: 1e3 / 75,
        maxDelta: 250,
        maxUpdatesPerFrame: 360
      };
    }
    return {
      fixedTimeStep: 1e3 / 60,
      maxDelta: 250,
      maxUpdatesPerFrame: 240
    };
  }
  function resolvePositiveNumber(value, fallback) {
    if (typeof value !== "number") return fallback;
    if (!Number.isFinite(value)) return fallback;
    if (value <= 0) return fallback;
    return value;
  }
  function resolvePositiveInteger(value, fallback) {
    if (typeof value !== "number") return fallback;
    if (!Number.isFinite(value)) return fallback;
    const rounded = Math.floor(value);
    if (rounded <= 0) return fallback;
    return rounded;
  }

  // packages/core/src/scene/Transform.ts
  var Transform = class {
    constructor(init) {
      this.x = 0;
      this.y = 0;
      this.rotation = 0;
      this.scaleX = 1;
      this.scaleY = 1;
      Object.assign(this, init);
    }
  };

  // packages/core/src/scene/Entity.ts
  var ENTITY_ID = 0;
  var Entity = class {
    constructor() {
      this.zIndex = 0;
      this.active = true;
      this.id = ENTITY_ID++;
      this.transform = new Transform();
    }
    onAdd() {
    }
    onRemove() {
    }
    onDestroy() {
    }
    update(_deltaTime) {
    }
    render(_renderer, _alpha = 1) {
    }
  };

  // packages/effects/src/utils/math.ts
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }
  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  var DEFAULT_NOISE_SEED = 2654435769;
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function() {
      a |= 0;
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function buildPerlinPermutationTable(seed) {
    const base = new Uint8Array(256);
    for (let i = 0; i < 256; i++) base[i] = i;
    const random = mulberry32(seed);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const tmp = base[i];
      base[i] = base[j];
      base[j] = tmp;
    }
    const table = new Uint8Array(512);
    for (let i = 0; i < 512; i++) table[i] = base[i & 255];
    return table;
  }
  var permutationTableCache = /* @__PURE__ */ new Map();
  function getPermutationTable(seed) {
    let table = permutationTableCache.get(seed);
    if (!table) {
      table = buildPerlinPermutationTable(seed);
      permutationTableCache.set(seed, table);
    }
    return table;
  }
  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(t, a, b) {
    return a + t * (b - a);
  }
  function grad(hash3, x, y) {
    const h = hash3 & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) !== 0 ? -u : u) + ((h & 2) !== 0 ? -2 * v : 2 * v);
  }
  function perlinRawNoise2D(x, y, table) {
    const flooredX = Math.floor(x);
    const flooredY = Math.floor(y);
    const X = flooredX & 255;
    const Y = flooredY & 255;
    const xf = x - flooredX;
    const yf = y - flooredY;
    const u = fade(xf);
    const v = fade(yf);
    const a = table[X] + Y;
    const aa = table[a];
    const ab = table[a + 1];
    const b = table[X + 1] + Y;
    const ba = table[b];
    const bb = table[b + 1];
    return lerp(
      v,
      lerp(u, grad(table[aa], xf, yf), grad(table[ba], xf - 1, yf)),
      lerp(u, grad(table[ab], xf, yf - 1), grad(table[bb], xf - 1, yf - 1))
    );
  }
  function perlinNoise2D(x, y, seed = DEFAULT_NOISE_SEED) {
    return 0.5 + 0.5 * clamp(perlinRawNoise2D(x, y, getPermutationTable(seed)), -1, 1);
  }
  function hash2D(ix, iy, offset, seed) {
    const seedPhase = (seed - DEFAULT_NOISE_SEED) * 0.7137;
    const s = Math.sin(ix * 127.1 + iy * 311.7 + offset + seedPhase) * 43758.5453;
    return s - Math.floor(s);
  }
  function cellularNoise2D(x, y, seed = DEFAULT_NOISE_SEED) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let minDistance = Infinity;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx;
        const cy = iy + dy;
        const fx = cx + hash2D(cx, cy, 0, seed);
        const fy = cy + hash2D(cx, cy, 91.7, seed);
        const ddx = fx - x;
        const ddy = fy - y;
        const distance = Math.sqrt(ddx * ddx + ddy * ddy);
        if (distance < minDistance) minDistance = distance;
      }
    }
    return clamp(minDistance / Math.SQRT2, 0, 1);
  }
  var TURBULENCE_OCTAVES = 4;
  function turbulenceNoise2D(x, y, octaves = TURBULENCE_OCTAVES, seed = DEFAULT_NOISE_SEED) {
    const table = getPermutationTable(seed);
    let sum = 0;
    let amplitude = 0.5;
    let frequency = 1;
    let amplitudeSum = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amplitude * perlinRawNoise2D(x * frequency, y * frequency, table);
      amplitudeSum += amplitude;
      amplitude *= 0.5;
      frequency *= 2;
    }
    return 0.5 + 0.5 * clamp(sum / amplitudeSum, -1, 1);
  }

  // packages/effects/src/entities/pixel-grid/normalizeConfig.ts
  var DEFAULT_COLORS = ["#334155", "#475569", "#64748b"];
  var DEFAULT_GAP = 7;
  var DEFAULT_EXPAND_EASE = 0.08;
  var DEFAULT_BREATH_SPEED = 1;
  var BLEND_MODES = ["max", "add", "multiply", "override"];
  var ORGANIC_NOISE_PATTERNS = ["waves", "perlin", "cells", "turbulence"];
  var ORGANIC_NOISE_POSITIONS = ["center", "follow-mouse"];
  var ORGANIC_NOISE_FALLOFFS = ["radial", "none"];
  var WAVE_WOBBLE_DIRECTIONS = ["horizontal", "vertical", "both"];
  var SCAN_LINE_DIRECTIONS = ["horizontal", "vertical"];
  function resolvePixelGridConfig(config) {
    const warnings = [];
    const resolvedMasks = normalizeMaskCollections(config, warnings);
    const hoverEffects = config.hoverEffects;
    const rippleEffects = config.rippleEffects;
    const hasValidColors = Array.isArray(config.colors) && config.colors.length > 0;
    if (!hasValidColors) {
      warnings.push("colors must be a non-empty array. Falling back to default colors.");
    }
    const colors = hasValidColors ? config.colors : DEFAULT_COLORS;
    const gap = ensurePositiveScalar(config.gap, DEFAULT_GAP, "gap", warnings);
    const expandEase = ensurePositiveScalar(config.expandEase, DEFAULT_EXPAND_EASE, "expandEase", warnings);
    const breathSpeed = ensurePositiveScalar(config.breathSpeed, DEFAULT_BREATH_SPEED, "breathSpeed", warnings);
    const resolvedHover = {
      mode: hoverEffects?.mode ?? "classic",
      radius: hoverEffects?.radius ?? 120,
      strength: hoverEffects?.strength ?? 1,
      interactionScope: hoverEffects?.interactionScope ?? "imageMask",
      deactivate: hoverEffects?.deactivate ?? 0.8,
      displace: hoverEffects?.displace ?? 3,
      jitter: hoverEffects?.jitter ?? 1.25,
      tintPalette: hoverEffects?.tintPalette ?? [],
      magnetic: {
        enabled: hoverEffects?.magnetic?.enabled ?? false,
        mode: hoverEffects?.magnetic?.mode ?? "attract",
        strength: clampMin(hoverEffects?.magnetic?.strength, 0, 2.5),
        radius: clampMin(hoverEffects?.magnetic?.radius, 0.1, hoverEffects?.radius ?? 120)
      }
    };
    let rippleMaxRadius = rippleEffects?.maxRadius;
    if (rippleMaxRadius !== void 0 && (!Number.isFinite(rippleMaxRadius) || rippleMaxRadius <= 0)) {
      warnings.push("rippleEffects.maxRadius must be > 0. Falling back to the canvas-derived default.");
      rippleMaxRadius = void 0;
    }
    const resolvedRipple = {
      speed: rippleEffects?.speed ?? 0.5,
      thickness: rippleEffects?.thickness ?? 50,
      strength: rippleEffects?.strength ?? 30,
      maxRipples: rippleEffects?.maxRipples ?? 20,
      enabled: rippleEffects?.enabled ?? true,
      deactivateMultiplier: rippleEffects?.deactivateMultiplier ?? 1,
      displaceMultiplier: rippleEffects?.displaceMultiplier ?? 1,
      jitterMultiplier: rippleEffects?.jitterMultiplier ?? 1,
      tintPalette: rippleEffects?.tintPalette ?? [],
      maxRadius: rippleMaxRadius
    };
    const sharedMorphHold = config.autoMorph?.intervalMs;
    const autoMorph = {
      enabled: config.autoMorph?.enabled ?? false,
      holdImageMs: config.autoMorph?.holdImageMs ?? sharedMorphHold ?? 2500,
      holdTextMs: config.autoMorph?.holdTextMs ?? sharedMorphHold ?? 2500,
      morphDurationMs: config.autoMorph?.morphDurationMs ?? 1200,
      intervalMs: config.autoMorph?.intervalMs ?? 0
    };
    const maskTimeline = resolveMaskTimeline(config, autoMorph, resolvedMasks, warnings);
    const breathing = {
      enabled: config.breathing?.enabled ?? false,
      speed: config.breathing?.speed ?? 1,
      radius: config.breathing?.radius ?? resolvedHover.radius,
      radiusY: config.breathing?.radiusY ?? config.breathing?.radius ?? resolvedHover.radius,
      strength: config.breathing?.strength ?? 0.9,
      minOpacity: config.breathing?.minOpacity ?? 0.55,
      maxOpacity: config.breathing?.maxOpacity ?? 1,
      affectHover: config.breathing?.affectHover ?? true,
      affectImage: config.breathing?.affectImage ?? true,
      affectText: config.breathing?.affectText ?? true
    };
    if (breathing.minOpacity > breathing.maxOpacity) {
      warnings.push("breathing.minOpacity cannot be greater than breathing.maxOpacity. Swapping values.");
      const min = breathing.maxOpacity;
      const max = breathing.minOpacity;
      breathing.minOpacity = min;
      breathing.maxOpacity = max;
    }
    if (config.organicRadius !== void 0) {
      warnings.push("organicRadius is deprecated. Use organicNoise.radius instead.");
    }
    if (config.organicStrength !== void 0) {
      warnings.push("organicStrength is deprecated. Use organicNoise.strength instead.");
    }
    if (config.organicSpeed !== void 0) {
      warnings.push("organicSpeed is deprecated. Use organicNoise.speed instead.");
    }
    const organicNoise = resolveOrganicNoiseLayer(
      config.organicNoise,
      false,
      "organicNoise",
      { radius: config.organicRadius, strength: config.organicStrength, speed: config.organicSpeed },
      warnings
    );
    const organicNoiseLayers = (config.organicNoises ?? []).map(
      (raw, i) => resolveOrganicNoiseLayer(raw, true, `organicNoises[${i}]`, void 0, warnings)
    );
    const detail = config.performance?.detail ?? "medium";
    const detailDefaults = getDetailDefaults(detail);
    const resolvedPerformance = {
      detail,
      viewportCulling: config.performance?.viewportCulling ?? detailDefaults.viewportCulling,
      cullingPadding: Math.max(0, config.performance?.cullingPadding ?? detailDefaults.cullingPadding),
      minRenderableSize: Math.max(
        0.1,
        config.performance?.minRenderableSize ?? detailDefaults.minRenderableSize
      ),
      maxRipplesCap: detailDefaults.maxRipplesCap,
      maxCellsCap: detailDefaults.maxCellsCap
    };
    const resolvedEffects = {
      paletteCycle: {
        enabled: config.effects?.paletteCycle?.enabled ?? false,
        speed: clampMin(config.effects?.paletteCycle?.speed, 0, 0.45),
        scope: config.effects?.paletteCycle?.scope ?? "activeOnly",
        activationThreshold: clampMin(config.effects?.paletteCycle?.activationThreshold, 0, 0.025),
        palette: sanitizePalette(
          config.effects?.paletteCycle?.palette,
          colors,
          warnings,
          "effects.paletteCycle.palette"
        )
      },
      dissolve: {
        enabled: config.effects?.dissolve?.enabled ?? false,
        speed: clampMin(config.effects?.dissolve?.speed, 0, 0.85),
        amount: clamp2(config.effects?.dissolve?.amount, 0, 1, 0.35),
        scope: config.effects?.dissolve?.scope ?? "activeOnly",
        activationThreshold: clampMin(config.effects?.dissolve?.activationThreshold, 0, 0.025)
      },
      shockwaveBurst: {
        enabled: config.effects?.shockwaveBurst?.enabled ?? false,
        speed: clampMin(config.effects?.shockwaveBurst?.speed, 0, 0.85),
        strength: clamp2(config.effects?.shockwaveBurst?.strength, 0, 2, 0.4),
        thickness: clamp2(config.effects?.shockwaveBurst?.thickness, 1, 160, 32),
        maxBursts: clampInt(config.effects?.shockwaveBurst?.maxBursts, 1, 64, 16),
        triggerMode: config.effects?.shockwaveBurst?.triggerMode ?? "pointerDown",
        activationThreshold: clampMin(config.effects?.shockwaveBurst?.activationThreshold, 0, 0.025),
        scope: config.effects?.shockwaveBurst?.scope ?? "activeOnly"
      },
      waveWobble: {
        enabled: config.effects?.waveWobble?.enabled ?? false,
        amplitude: clampMin(config.effects?.waveWobble?.amplitude, 0, 6),
        frequency: clampMin(config.effects?.waveWobble?.frequency, 0, 0.02),
        speed: clampMin(config.effects?.waveWobble?.speed, 0, 1),
        direction: resolveWaveWobbleDirection(config.effects?.waveWobble?.direction, warnings),
        scope: config.effects?.waveWobble?.scope ?? "activeOnly",
        activationThreshold: clampMin(config.effects?.waveWobble?.activationThreshold, 0, 0.025)
      },
      cursorSpotlight: {
        enabled: config.effects?.cursorSpotlight?.enabled ?? false,
        radius: clampMin(config.effects?.cursorSpotlight?.radius, 0, 180),
        falloff: clampMin(config.effects?.cursorSpotlight?.falloff, 0, 140),
        minOpacity: clamp2(config.effects?.cursorSpotlight?.minOpacity, 0, 1, 0.12)
      },
      chromaticBreathing: {
        enabled: config.effects?.chromaticBreathing?.enabled ?? false,
        speed: clampMin(config.effects?.chromaticBreathing?.speed, 0, 1),
        palette: sanitizePalette(
          config.effects?.chromaticBreathing?.palette,
          colors,
          warnings,
          "effects.chromaticBreathing.palette"
        ),
        scope: config.effects?.chromaticBreathing?.scope ?? "activeOnly",
        activationThreshold: clampMin(
          config.effects?.chromaticBreathing?.activationThreshold,
          0,
          0.025
        )
      },
      scanLineReveal: {
        enabled: config.effects?.scanLineReveal?.enabled ?? false,
        direction: resolveScanLineDirection(config.effects?.scanLineReveal?.direction, warnings),
        speed: clampMin(config.effects?.scanLineReveal?.speed, 0, 80),
        bandWidth: clampMin(config.effects?.scanLineReveal?.bandWidth, 1, 60),
        loop: config.effects?.scanLineReveal?.loop ?? true
      },
      magneticTrail: {
        enabled: config.effects?.magneticTrail?.enabled ?? false,
        radius: clampMin(config.effects?.magneticTrail?.radius, 0, 90),
        strength: clampMin(config.effects?.magneticTrail?.strength, 0, 1.2),
        lifetimeMs: clampMin(config.effects?.magneticTrail?.lifetimeMs, 0, 500),
        maxPoints: clampInt(config.effects?.magneticTrail?.maxPoints, 1, 64, 24),
        sampleIntervalMs: clampMin(config.effects?.magneticTrail?.sampleIntervalMs, 0, 40),
        scope: config.effects?.magneticTrail?.scope ?? "activeOnly",
        activationThreshold: clampMin(config.effects?.magneticTrail?.activationThreshold, 0, 0.025)
      },
      glitchRgbSplit: {
        enabled: config.effects?.glitchRgbSplit?.enabled ?? false,
        radius: clampMin(config.effects?.glitchRgbSplit?.radius, 0, 70),
        jitterAmount: clampMin(config.effects?.glitchRgbSplit?.jitterAmount, 0, 4),
        durationMs: clampMin(config.effects?.glitchRgbSplit?.durationMs, 1, 220),
        maxBursts: clampInt(config.effects?.glitchRgbSplit?.maxBursts, 1, 32, 6),
        triggerMode: config.effects?.glitchRgbSplit?.triggerMode ?? "pointerDown",
        scope: config.effects?.glitchRgbSplit?.scope ?? "activeOnly",
        activationThreshold: clampMin(config.effects?.glitchRgbSplit?.activationThreshold, 0, 0.025)
      },
      gravityFallApart: {
        enabled: config.effects?.gravityFallApart?.enabled ?? false,
        gravity: clampMin(config.effects?.gravityFallApart?.gravity, 0, 9e-4),
        fallDurationMs: clampMin(config.effects?.gravityFallApart?.fallDurationMs, 1, 650),
        activationThreshold: clampMin(
          config.effects?.gravityFallApart?.activationThreshold,
          0,
          0.025
        )
      },
      constellationConnect: {
        enabled: config.effects?.constellationConnect?.enabled ?? false,
        radius: clampMin(config.effects?.constellationConnect?.radius, 0, 140),
        linkDistance: clampMin(config.effects?.constellationConnect?.linkDistance, 0, 45),
        maxCandidates: clampInt(config.effects?.constellationConnect?.maxCandidates, 2, 400, 120),
        strength: clamp2(config.effects?.constellationConnect?.strength, 0, 2, 1),
        activationThreshold: clampMin(
          config.effects?.constellationConnect?.activationThreshold,
          0,
          0.025
        )
      }
    };
    return {
      colors,
      gap,
      expandEase,
      breathSpeed,
      respectReducedMotion: config.respectReducedMotion ?? true,
      hoverEffects: resolvedHover,
      rippleEffects: resolvedRipple,
      breathing,
      autoMorph,
      organicNoise,
      organicNoiseLayers,
      maskTimeline,
      performance: resolvedPerformance,
      effects: resolvedEffects,
      initialMask: config.initialMask ?? "image",
      imageMasks: resolvedMasks.imageMasks,
      textMasks: resolvedMasks.textMasks,
      warnings: Array.from(new Set(warnings))
    };
  }
  function resolveOrganicNoiseLayer(raw, defaultEnabled, sourceLabel, legacy, warnings) {
    let pattern = raw?.pattern ?? "waves";
    if (!ORGANIC_NOISE_PATTERNS.includes(pattern)) {
      warnings.push(`${sourceLabel}.pattern "${pattern}" is not recognized. Falling back to "waves".`);
      pattern = "waves";
    }
    let position = raw?.position ?? "center";
    if (!ORGANIC_NOISE_POSITIONS.includes(position)) {
      warnings.push(`${sourceLabel}.position "${position}" is not recognized. Falling back to "center".`);
      position = "center";
    }
    let falloff = raw?.falloff ?? "radial";
    if (!ORGANIC_NOISE_FALLOFFS.includes(falloff)) {
      warnings.push(`${sourceLabel}.falloff "${falloff}" is not recognized. Falling back to "radial".`);
      falloff = "radial";
    }
    const seed = typeof raw?.seed === "number" && Number.isFinite(raw.seed) ? raw.seed : DEFAULT_NOISE_SEED;
    return {
      enabled: raw?.enabled ?? defaultEnabled,
      radius: raw?.radius ?? legacy?.radius ?? 150,
      strength: raw?.strength ?? legacy?.strength ?? 0.4,
      speed: raw?.speed ?? legacy?.speed ?? 2e-3,
      pattern,
      scale: clampMin(raw?.scale, 0.01, 1),
      position,
      falloff,
      seed
    };
  }
  function resolveTextMaskFont(mask) {
    if (typeof mask.font === "string" && mask.font.trim().length > 0) {
      return mask.font.trim();
    }
    const fontSizeRaw = mask.fontSize;
    const resolvedSize = typeof fontSizeRaw === "number" && Number.isFinite(fontSizeRaw) ? Math.max(1, fontSizeRaw) : 160;
    const fontWeightRaw = mask.fontWeight;
    const resolvedWeight = typeof fontWeightRaw === "number" ? String(Math.max(100, Math.min(900, Math.round(fontWeightRaw)))) : typeof fontWeightRaw === "string" && fontWeightRaw.trim().length > 0 ? fontWeightRaw.trim() : "bold";
    const resolvedFamily = typeof mask.fontFamily === "string" && mask.fontFamily.trim().length > 0 ? mask.fontFamily.trim() : "Arial";
    return `${resolvedWeight} ${resolvedSize}px ${resolvedFamily}`;
  }
  function normalizeMaskCollections(config, warnings) {
    const imageMasks = [];
    const textMasks = [];
    const byId = /* @__PURE__ */ new Map();
    const timelineItemRefs = [];
    const usedIds = /* @__PURE__ */ new Set();
    const counters = {
      image: 1,
      text: 1
    };
    const nextGeneratedId = (type) => {
      while (true) {
        const candidate = `${type}-${counters[type]++}`;
        if (!usedIds.has(candidate)) {
          return candidate;
        }
      }
    };
    const resolveId = (type, sourcePath, rawId) => {
      const hasId = typeof rawId === "string";
      const normalizedId = hasId ? rawId.trim() : "";
      if (hasId && normalizedId.length === 0) {
        warnings.push(`${sourcePath}: empty mask id is not allowed.`);
        return null;
      }
      const id = normalizedId.length > 0 ? normalizedId : nextGeneratedId(type);
      if (usedIds.has(id)) {
        warnings.push(`${sourcePath}: duplicate mask id "${id}" ignored.`);
        return null;
      }
      usedIds.add(id);
      byId.set(id, {
        id,
        type
      });
      return id;
    };
    const addImageMask = (source) => {
      const src = typeof source.value.src === "string" ? source.value.src.trim() : "";
      if (src.length === 0) {
        warnings.push(`${source.sourcePath}: missing "src", mask ignored.`);
        return;
      }
      const id = resolveId("image", source.sourcePath, source.value.id);
      if (!id) return;
      const ref = {
        id,
        type: "image"
      };
      if (source.trackTimelineItem) {
        timelineItemRefs.push(ref);
      }
      imageMasks.push({
        ...source.value,
        id,
        src
      });
    };
    const addTextMask = (source) => {
      const text = typeof source.value.text === "string" ? source.value.text : "";
      if (!text.trim()) {
        warnings.push(`${source.sourcePath}: missing "text", mask ignored.`);
        return;
      }
      const id = resolveId("text", source.sourcePath, source.value.id);
      if (!id) return;
      const ref = {
        id,
        type: "text"
      };
      if (source.trackTimelineItem) {
        timelineItemRefs.push(ref);
      }
      textMasks.push({
        ...source.value,
        id,
        text,
        font: resolveTextMaskFont(source.value)
      });
    };
    const imageSources = [];
    for (let i = 0; i < (config.imageMasks?.length ?? 0); i++) {
      imageSources.push({
        value: config.imageMasks[i],
        sourcePath: `imageMasks[${i}]`
      });
    }
    if (config.imageMask) {
      imageSources.push({
        value: config.imageMask,
        sourcePath: "imageMask"
      });
    }
    const textSources = [];
    for (let i = 0; i < (config.textMasks?.length ?? 0); i++) {
      textSources.push({
        value: config.textMasks[i],
        sourcePath: `textMasks[${i}]`
      });
    }
    if (config.textMask) {
      textSources.push({
        value: config.textMask,
        sourcePath: "textMask"
      });
    }
    for (const source of imageSources) addImageMask(source);
    for (const source of textSources) addTextMask(source);
    const timelineItems = config.maskTimeline?.items ?? [];
    for (let i = 0; i < timelineItems.length; i++) {
      const item = timelineItems[i];
      const sourcePath = `maskTimeline.items[${i}]`;
      if (item.type === "image") {
        addImageMask({
          value: item,
          sourcePath,
          trackTimelineItem: true
        });
        continue;
      }
      if (item.type === "text") {
        addTextMask({
          value: item,
          sourcePath,
          trackTimelineItem: true
        });
        continue;
      }
      warnings.push(`${sourcePath}: unknown item type.`);
    }
    return {
      imageMasks,
      textMasks,
      byId,
      timelineItemRefs,
      firstByType: {
        image: imageMasks[0] ? {
          id: imageMasks[0].id,
          type: "image"
        } : null,
        text: textMasks[0] ? {
          id: textMasks[0].id,
          type: "text"
        } : null
      }
    };
  }
  function resolveMaskTimeline(config, autoMorph, masks, warnings) {
    const explicitSteps = config.maskTimeline?.steps ?? [];
    const hasExplicitSteps = explicitSteps.length > 0;
    const itemSteps = masks.timelineItemRefs.map((ref) => ({
      mask: ref.type,
      assetId: ref.id
    }));
    const hasItemSteps = itemSteps.length > 0;
    const legacySteps = autoMorph.enabled ? [
      {
        mask: "image",
        assetId: masks.firstByType.image?.id,
        holdMs: autoMorph.holdImageMs + autoMorph.intervalMs,
        transition: {
          mode: "morph",
          durationMs: autoMorph.morphDurationMs
        }
      },
      {
        mask: "text",
        assetId: masks.firstByType.text?.id,
        holdMs: autoMorph.holdTextMs + autoMorph.intervalMs,
        transition: {
          mode: "morph",
          durationMs: autoMorph.morphDurationMs
        }
      }
    ] : [];
    const sourceSteps = hasExplicitSteps ? explicitSteps : hasItemSteps ? itemSteps : legacySteps;
    const defaultTransition = {
      mode: config.maskTimeline?.defaultTransition?.mode ?? "morph",
      durationMs: Math.max(1, config.maskTimeline?.defaultTransition?.durationMs ?? autoMorph.morphDurationMs),
      seed: config.maskTimeline?.defaultTransition?.seed ?? 1337
    };
    const defaultHoldMs = Math.max(0, config.maskTimeline?.defaultHoldMs ?? 2500);
    const enabled = config.maskTimeline?.enabled ?? sourceSteps.length > 0;
    const loop = config.maskTimeline?.loop ?? true;
    const autoplay = config.maskTimeline?.autoplay ?? true;
    const initialStepRaw = config.maskTimeline?.initialStep ?? 0;
    const resolveFallbackRef = (preferredType, sourcePath) => {
      if (preferredType === "image") {
        const image = masks.firstByType.image;
        if (image) return image;
        const text = masks.firstByType.text;
        if (text) {
          if (sourcePath) {
            warnings.push(`${sourcePath}: no image masks available, falling back to text mask "${text.id}".`);
          }
          return text;
        }
        return null;
      }
      if (preferredType === "text") {
        const text = masks.firstByType.text;
        if (text) return text;
        const image = masks.firstByType.image;
        if (image) {
          if (sourcePath) {
            warnings.push(`${sourcePath}: no text masks available, falling back to image mask "${image.id}".`);
          }
          return image;
        }
        return null;
      }
      return masks.firstByType.image ?? masks.firstByType.text ?? null;
    };
    const resolveMaskRefEntry = (entry, sourcePath) => {
      const preferredType = entry.maskType ?? entry.mask;
      const rawAssetId = typeof entry.assetId === "string" ? entry.assetId : void 0;
      const rawMaskId = typeof entry.maskId === "string" ? entry.maskId : void 0;
      if (rawAssetId !== void 0 && rawAssetId.trim().length === 0) {
        warnings.push(`${sourcePath}: empty "assetId" is not allowed.`);
      }
      if (rawMaskId !== void 0 && rawMaskId.trim().length === 0) {
        warnings.push(`${sourcePath}: empty "maskId" is not allowed.`);
      }
      const normalizedAssetId = rawAssetId?.trim() ?? "";
      const normalizedMaskId = rawMaskId?.trim() ?? "";
      if (normalizedAssetId.length > 0 && normalizedMaskId.length > 0 && normalizedAssetId !== normalizedMaskId) {
        warnings.push(
          `${sourcePath}: "assetId" and "maskId" both provided with different values; using assetId "${normalizedAssetId}".`
        );
      }
      const resolvedId = normalizedAssetId.length > 0 ? normalizedAssetId : normalizedMaskId.length > 0 ? normalizedMaskId : "";
      if (resolvedId.length > 0) {
        const byId = masks.byId.get(resolvedId);
        if (byId) {
          if (preferredType && byId.type !== preferredType) {
            warnings.push(
              `${sourcePath}: asset "${resolvedId}" is "${byId.type}" but step requested "${preferredType}".`
            );
          }
          return {
            mask: byId.type,
            maskRef: byId
          };
        }
        warnings.push(`${sourcePath}: unknown asset id "${resolvedId}".`);
      }
      if (!preferredType && resolvedId.length === 0) {
        warnings.push(`${sourcePath}: missing mask reference; using first available mask.`);
      }
      const fallbackRef = resolveFallbackRef(preferredType, sourcePath);
      return {
        mask: fallbackRef?.type ?? preferredType ?? "image",
        maskRef: fallbackRef
      };
    };
    const resolveStepMaskRef = (step, index) => resolveMaskRefEntry(step, `maskTimeline.steps[${index}]`);
    const resolveComboMaskRefs = (step, index) => {
      const entries = step.masks ?? [];
      if (entries.length === 0) return [];
      const seenTypes = /* @__PURE__ */ new Set();
      const refs = [];
      entries.forEach((entry, entryIndex) => {
        const sourcePath = `maskTimeline.steps[${index}].masks[${entryIndex}]`;
        const { maskRef } = resolveMaskRefEntry(entry, sourcePath);
        if (!maskRef) return;
        if (seenTypes.has(maskRef.type)) {
          warnings.push(
            `${sourcePath}: only one "${maskRef.type}" mask is supported per step; extra ignored.`
          );
          return;
        }
        seenTypes.add(maskRef.type);
        let blendMode;
        if (entry.blendMode !== void 0) {
          if (BLEND_MODES.includes(entry.blendMode)) {
            blendMode = entry.blendMode;
          } else {
            warnings.push(
              `${sourcePath}: invalid blendMode "${entry.blendMode}", ignored (using "max").`
            );
          }
        }
        refs.push({ id: maskRef.id, type: maskRef.type, blendMode });
      });
      return refs;
    };
    const resolvedSteps = sourceSteps.map((step, index) => {
      const maskRefs = resolveComboMaskRefs(step, index);
      const singular = maskRefs.length > 0 ? { mask: maskRefs[0].type, maskRef: maskRefs[0] } : resolveStepMaskRef(step, index);
      return {
        ...singular,
        ...maskRefs.length > 0 ? { maskRefs } : {},
        holdMs: Math.max(0, step.holdMs ?? defaultHoldMs),
        transition: {
          mode: step.transition?.mode ?? step.mode ?? defaultTransition.mode,
          durationMs: Math.max(1, step.transition?.durationMs ?? step.durationMs ?? defaultTransition.durationMs),
          seed: step.transition?.seed ?? defaultTransition.seed + index * 97
        }
      };
    });
    const initialStep = resolvedSteps.length === 0 ? 0 : Math.min(
      resolvedSteps.length - 1,
      Math.max(0, Math.floor(initialStepRaw))
    );
    return {
      enabled,
      loop,
      autoplay,
      initialStep,
      steps: resolvedSteps
    };
  }
  function getDetailDefaults(detail) {
    if (detail === "low") {
      return {
        viewportCulling: true,
        cullingPadding: 12,
        minRenderableSize: 1,
        maxRipplesCap: 24,
        maxCellsCap: 12e4
      };
    }
    if (detail === "high") {
      return {
        viewportCulling: true,
        cullingPadding: 28,
        minRenderableSize: 0.5,
        maxRipplesCap: 80,
        maxCellsCap: 32e4
      };
    }
    return {
      viewportCulling: true,
      cullingPadding: 20,
      minRenderableSize: 0.75,
      maxRipplesCap: 48,
      maxCellsCap: 2e5
    };
  }
  function clamp2(value, min, max, fallback) {
    if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }
  function clampInt(value, min, max, fallback) {
    if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
    const rounded = Math.round(value);
    if (rounded < min) return min;
    if (rounded > max) return max;
    return rounded;
  }
  function clampMin(value, min, fallback) {
    if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
    return Math.max(min, value);
  }
  function ensurePositiveScalar(value, fallback, label, warnings) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
    warnings.push(`${label} must be > 0. Falling back to ${fallback}.`);
    return fallback;
  }
  function sanitizePalette(candidate, gridColors, warnings, fieldPath) {
    if (!candidate) {
      return gridColors;
    }
    const sanitized = candidate.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
    if (sanitized.length === 0) {
      warnings.push(`${fieldPath}: no valid colors found, using grid colors.`);
      return gridColors;
    }
    return sanitized;
  }
  function resolveWaveWobbleDirection(value, warnings) {
    if (value === void 0) return "both";
    if (WAVE_WOBBLE_DIRECTIONS.includes(value)) return value;
    warnings.push(
      `effects.waveWobble.direction: invalid value "${value}". Falling back to "both".`
    );
    return "both";
  }
  function resolveScanLineDirection(value, warnings) {
    if (value === void 0) return "horizontal";
    if (SCAN_LINE_DIRECTIONS.includes(value)) return value;
    warnings.push(
      `effects.scanLineReveal.direction: invalid value "${value}". Falling back to "horizontal".`
    );
    return "horizontal";
  }

  // packages/effects/src/entities/pixel-grid/internal/cell-buffer.ts
  function createCellBuffer(columns, rows, gap, colors) {
    const count = columns * rows;
    const buffer = {
      count,
      gap,
      maxSize: gap,
      x: new Float32Array(count),
      y: new Float32Array(count),
      size: new Float32Array(count),
      previousSize: new Float32Array(count),
      targetSize: new Float32Array(count),
      offsetX: new Float32Array(count),
      previousOffsetX: new Float32Array(count),
      offsetY: new Float32Array(count),
      previousOffsetY: new Float32Array(count),
      opacity: new Float32Array(count).fill(1),
      previousOpacity: new Float32Array(count).fill(1),
      breathPhase: new Float32Array(count),
      breathOffset: new Float32Array(count),
      color: new Array(count),
      baseColor: new Array(count)
    };
    for (let x = 0; x < columns; x++) {
      for (let y = 0; y < rows; y++) {
        const i = x * rows + y;
        buffer.x[i] = x * gap;
        buffer.y[i] = y * gap;
        const color = colors[Math.floor(Math.random() * colors.length)];
        buffer.color[i] = color;
        buffer.baseColor[i] = color;
        buffer.breathPhase[i] = Math.random() * Math.PI * 2;
        buffer.breathOffset[i] = Math.random() * 0.5 + 0.5;
      }
    }
    return buffer;
  }
  function getBreathFactor(buffer, index, time, breathSpeed) {
    const t = time * 1e-3 * breathSpeed;
    return (Math.sin(t + buffer.breathPhase[index]) * 0.5 + 0.5) * buffer.breathOffset[index];
  }
  function updateCell(buffer, index, expandEase) {
    buffer.size[index] += (buffer.targetSize[index] - buffer.size[index]) * expandEase;
  }
  function snapshotPreviousState(buffer, index) {
    buffer.previousSize[index] = buffer.size[index];
    buffer.previousOffsetX[index] = buffer.offsetX[index];
    buffer.previousOffsetY[index] = buffer.offsetY[index];
    buffer.previousOpacity[index] = buffer.opacity[index];
  }
  function resetVisualState(buffer, index) {
    buffer.offsetX[index] = 0;
    buffer.offsetY[index] = 0;
    buffer.color[index] = buffer.baseColor[index];
    buffer.opacity[index] = 1;
  }

  // packages/effects/src/entities/pixel-grid/internal/runtime-state.ts
  function createPixelGridRuntimeState(cellCount) {
    return {
      reactiveTime: 0,
      activeRipples: [],
      recycledRipples: [],
      activeMaskWeightCache: new Float32Array(cellCount),
      imageMaskWeightCache: new Float32Array(cellCount),
      textMaskWeightCache: new Float32Array(cellCount)
    };
  }
  function resetCell(buffer, index) {
    snapshotPreviousState(buffer, index);
    buffer.targetSize[index] = 0;
    resetVisualState(buffer, index);
  }
  function compactAliveRipples(ripples, recycled) {
    let write = 0;
    for (let read = 0; read < ripples.length; read++) {
      const ripple = ripples[read];
      if (ripple.isAlive()) {
        ripples[write++] = ripple;
      } else if (recycled) {
        recycled.push(ripple);
      }
    }
    ripples.length = write;
  }

  // packages/effects/src/entities/pixel-grid/internal/mask-registry.ts
  function createMaskRegistry(params) {
    const all = [...params.imageMasks, ...params.textMasks];
    const byId = /* @__PURE__ */ new Map();
    const byType = {
      image: [],
      text: []
    };
    for (const entry of all) {
      if (byId.has(entry.id)) {
        continue;
      }
      byId.set(entry.id, entry);
      byType[entry.type].push(entry);
    }
    const getById = (id) => byId.get(id) ?? null;
    const getFirstByType = (type) => byType[type][0] ?? null;
    const resolve = (ref, fallbackType) => {
      if (ref) {
        const byRef = getById(ref.id);
        if (byRef) return byRef;
      }
      if (fallbackType === "image") {
        return getFirstByType("image") ?? getFirstByType("text");
      }
      if (fallbackType === "text") {
        return getFirstByType("text") ?? getFirstByType("image");
      }
      return getFirstByType("image") ?? getFirstByType("text");
    };
    return {
      getById,
      getFirstByType,
      resolve,
      getAll: () => all,
      hasAny: () => all.length > 0
    };
  }

  // packages/effects/src/influences/Masks/MaskInfluence.ts
  var MaskInfluence = class {
    constructor(centerX, centerY, strength = 1) {
      this.centerX = centerX;
      this.centerY = centerY;
      this.strength = strength;
      this.priority = 8;
      this.blendMode = "max";
      this.width = 0;
      this.height = 0;
      // Buffer sampling resolution, decoupled from the world-space footprint (width/height)
      // above. 0 means "unset" -- resolved via getEffectiveBufferWidth/Height rather than
      // used directly, so subclasses that never touch these (every mask except a
      // gap-aware ImageMaskInfluence) transparently fall back to the footprint size,
      // preserving today's 1:1 behavior without needing to opt in.
      this.bufferWidth = 0;
      this.bufferHeight = 0;
      this.sampleBlockX = 1;
      this.sampleBlockY = 1;
    }
    // 🔥 UPDATE FINAL (no abstract)
    update(delta) {
      this.onUpdate(delta);
      this.generateMask();
    }
    isAlive() {
      return true;
    }
    getBounds() {
      return {
        minX: this.centerX - this.width * 0.5,
        maxX: this.centerX + this.width * 0.5,
        minY: this.centerY - this.height * 0.5,
        maxY: this.centerY + this.height * 0.5
      };
    }
    getBuffer() {
      return this.buffer;
    }
    getWidth() {
      return this.width;
    }
    getHeight() {
      return this.height;
    }
    getEffectiveBufferWidth() {
      return this.bufferWidth > 0 ? this.bufferWidth : this.width;
    }
    getEffectiveBufferHeight() {
      return this.bufferHeight > 0 ? this.bufferHeight : this.height;
    }
    getBufferWidth() {
      return this.getEffectiveBufferWidth();
    }
    getBufferHeight() {
      return this.getEffectiveBufferHeight();
    }
    getInfluence(x, y, maxSize) {
      if (!this.buffer) return 0;
      const originX = this.centerX - this.width * 0.5;
      const originY = this.centerY - this.height * 0.5;
      const localX = x - originX;
      const localY = y - originY;
      if (localX < 0 || localY < 0 || localX >= this.width || localY >= this.height) {
        return 0;
      }
      const bufferWidth = this.getEffectiveBufferWidth();
      const bufferHeight = this.getEffectiveBufferHeight();
      const bufX = localX * (bufferWidth / this.width);
      const bufY = localY * (bufferHeight / this.height);
      const blockStartX = Math.floor(bufX - (this.sampleBlockX - 1) / 2);
      const blockStartY = Math.floor(bufY - (this.sampleBlockY - 1) / 2);
      let sum = 0;
      let count = 0;
      for (let by = blockStartY; by < blockStartY + this.sampleBlockY; by++) {
        if (by < 0 || by >= bufferHeight) continue;
        for (let bx = blockStartX; bx < blockStartX + this.sampleBlockX; bx++) {
          if (bx < 0 || bx >= bufferWidth) continue;
          sum += this.buffer[by * bufferWidth + bx];
          count++;
        }
      }
      if (count === 0) return 0;
      return sum / count * maxSize * this.strength;
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/timeline-transition-mask.ts
  var transitionArrayPool = /* @__PURE__ */ new Map();
  var transitionArrayAllocations = 0;
  function acquireTransitionArray(size) {
    const bucket = transitionArrayPool.get(size);
    if (bucket && bucket.length > 0) {
      return bucket.pop();
    }
    transitionArrayAllocations++;
    return new Float32Array(size);
  }
  function releaseTransitionArray(buffer) {
    const size = buffer.length;
    let bucket = transitionArrayPool.get(size);
    if (!bucket) {
      bucket = [];
      transitionArrayPool.set(size, bucket);
    }
    bucket.push(buffer);
  }
  var TimelineTransitionMaskInfluence = class extends MaskInfluence {
    constructor(maskA, maskB, durationMs, mode, seed) {
      const boundsA = maskA.getBounds();
      const boundsB = maskB.getBounds();
      const minX = Math.min(boundsA.minX, boundsB.minX);
      const maxX = Math.max(boundsA.maxX, boundsB.maxX);
      const minY = Math.min(boundsA.minY, boundsB.minY);
      const maxY = Math.max(boundsA.maxY, boundsB.maxY);
      const width = Math.max(1, Math.ceil(maxX - minX));
      const height = Math.max(1, Math.ceil(maxY - minY));
      super(minX + width * 0.5, minY + height * 0.5, 1);
      this.maskA = maskA;
      this.maskB = maskB;
      this.durationMs = durationMs;
      this.mode = mode;
      this.seed = seed;
      this.time = 0;
      this.t = 0;
      this.finished = false;
      this.resourcesReleased = false;
      this.width = width;
      this.height = height;
      this.sampleOriginX = minX;
      this.sampleOriginY = minY;
      this.buffer = acquireTransitionArray(this.width * this.height);
      this.durationMsSafe = Math.max(1, durationMs);
      this.sourceA = acquireTransitionArray(this.buffer.length);
      this.sourceB = acquireTransitionArray(this.buffer.length);
      this.sampleMaskInWorldSpace(this.maskA, this.sourceA);
      this.sampleMaskInWorldSpace(this.maskB, this.sourceB);
      this.dissolveThresholds = this.mode === "dissolve" ? acquireTransitionArray(this.buffer.length) : null;
      if (this.dissolveThresholds) {
        fillThresholds(this.dissolveThresholds, this.seed);
      }
    }
    update(delta) {
      if (this.finished) return;
      this.time += delta;
      this.t = Math.min(1, this.time / this.durationMsSafe);
      const buffer = this.buffer;
      const sourceA = this.sourceA;
      const sourceB = this.sourceB;
      if (this.mode === "dissolve" && this.dissolveThresholds) {
        const thresholds = this.dissolveThresholds;
        for (let i = 0; i < buffer.length; i++) {
          buffer[i] = thresholds[i] <= this.t ? sourceB[i] : sourceA[i];
        }
      } else {
        const blend = this.mode === "morph" ? this.t * this.t * (3 - 2 * this.t) : this.t;
        const invBlend = 1 - blend;
        for (let i = 0; i < buffer.length; i++) {
          buffer[i] = sourceA[i] * invBlend + sourceB[i] * blend;
        }
      }
      if (this.t >= 1) {
        this.finished = true;
      }
    }
    onUpdate(delta) {
      void delta;
    }
    generateMask() {
    }
    isAlive() {
      return !this.finished;
    }
    releaseResources() {
      if (this.resourcesReleased) return;
      releaseTransitionArray(this.buffer);
      releaseTransitionArray(this.sourceA);
      releaseTransitionArray(this.sourceB);
      if (this.dissolveThresholds) {
        releaseTransitionArray(this.dissolveThresholds);
        this.dissolveThresholds = null;
      }
      this.resourcesReleased = true;
    }
    sampleMaskInWorldSpace(mask, target) {
      const source = mask.getBuffer();
      const sourceWidth = mask.getWidth();
      const sourceHeight = mask.getHeight();
      if (sourceWidth <= 0 || sourceHeight <= 0 || source.length === 0) {
        target.fill(0);
        return;
      }
      let write = 0;
      for (let y = 0; y < this.height; y++) {
        const worldY = this.sampleOriginY + y + 0.5;
        for (let x = 0; x < this.width; x++) {
          const worldX = this.sampleOriginX + x + 0.5;
          target[write++] = mask.getInfluence(worldX, worldY, 1);
        }
      }
    }
  };
  function fillThresholds(buffer, seed) {
    for (let i = 0; i < buffer.length; i++) {
      buffer[i] = hash01(i, seed);
    }
  }
  function hash01(index, seed) {
    let value = index ^ seed;
    value = value ^ 61 ^ value >>> 16;
    value = value + (value << 3);
    value = value ^ value >>> 4;
    value = Math.imul(value, 668265261);
    value = value ^ value >>> 15;
    return (value >>> 0) / 4294967295;
  }

  // packages/effects/src/entities/pixel-grid/internal/mask-state-machine.ts
  function createMaskStateMachine(params) {
    const { influenceManager } = params;
    const registry = createMaskRegistry({
      imageMasks: params.imageMasks,
      textMasks: params.textMasks
    });
    let imageMask = null;
    let textMask = null;
    let morphMask = null;
    let phase = "hold";
    let currentMask = null;
    let transitionTargetMask = null;
    let transitionTargetStepIndex = -1;
    let currentStepIndex = -1;
    let stateTimer = 0;
    let playing = false;
    const setActiveTypeMasks = (...entries) => {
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
        releaseMorphResources(morphMask);
      }
      setActiveTypeMasks();
    };
    const setActiveMasks = (masks) => {
      for (const entry of registry.getAll()) {
        influenceManager.remove(entry.influence);
      }
      for (const mask of masks) {
        influenceManager.add(mask.influence);
        resetMaskRevealIfSupported(mask.influence);
      }
      setActiveTypeMasks(...masks);
    };
    const getCurrentStepTransition = () => {
      if (currentStepIndex < 0) return null;
      return params.maskTimeline.steps[currentStepIndex]?.transition ?? null;
    };
    const getNextStepIndex = () => {
      if (params.maskTimeline.steps.length === 0) return null;
      const nextIndex = currentStepIndex + 1;
      if (nextIndex < params.maskTimeline.steps.length) {
        return nextIndex;
      }
      if (!params.maskTimeline.loop) return null;
      return 0;
    };
    const resolveMaskForStep = (stepIndex) => {
      const step = params.maskTimeline.steps[stepIndex];
      if (!step) return null;
      const entry = registry.resolve(step.maskRef, step.mask);
      if (entry) entry.influence.blendMode = "max";
      return entry;
    };
    const isComboStep = (stepIndex) => (params.maskTimeline.steps[stepIndex]?.maskRefs?.length ?? 0) > 0;
    const resolveMasksForStep = (stepIndex) => {
      const step = params.maskTimeline.steps[stepIndex];
      if (!step) return [];
      if (step.maskRefs && step.maskRefs.length > 0) {
        const resolved = [];
        for (const ref of step.maskRefs) {
          const entry = registry.resolve(ref, ref.type);
          if (entry) {
            entry.influence.blendMode = ref.blendMode ?? "max";
            resolved.push(entry);
          }
        }
        return resolved;
      }
      const single = resolveMaskForStep(stepIndex);
      return single ? [single] : [];
    };
    const finalizeTransition = () => {
      if (morphMask) {
        influenceManager.remove(morphMask);
        releaseMorphResources(morphMask);
      }
      morphMask = null;
      currentMask = transitionTargetMask;
      currentStepIndex = transitionTargetStepIndex;
      setActiveMasks(currentMask ? [currentMask] : []);
      phase = "hold";
      transitionTargetMask = null;
      transitionTargetStepIndex = -1;
      stateTimer = 0;
    };
    const startTransitionToStep = (nextStepIndex) => {
      const nextStep = params.maskTimeline.steps[nextStepIndex];
      if (!nextStep) {
        playing = false;
        return;
      }
      const resolvedMasks = resolveMasksForStep(nextStepIndex);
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
        transition.seed
      );
      influenceManager.add(morphMask);
      phase = "transition";
      transitionTargetMask = nextMask;
      transitionTargetStepIndex = nextStepIndex;
      setActiveTypeMasks(currentMask, nextMask);
      stateTimer = 0;
    };
    const reset = () => {
      removeAllMaskInfluences();
      phase = "hold";
      transitionTargetMask = null;
      transitionTargetStepIndex = -1;
      stateTimer = 0;
      currentStepIndex = -1;
      currentMask = null;
      morphMask = null;
      if (params.maskTimeline.enabled && params.maskTimeline.steps.length > 0) {
        currentStepIndex = params.maskTimeline.initialStep;
        let initialMasks = resolveMasksForStep(currentStepIndex);
        if (initialMasks.length === 0) {
          const fallback2 = registry.resolve(null, params.initialMask);
          if (fallback2) fallback2.influence.blendMode = "max";
          initialMasks = fallback2 ? [fallback2] : [];
        }
        currentMask = initialMasks[0] ?? null;
        setActiveMasks(initialMasks);
        playing = params.maskTimeline.autoplay;
        return;
      }
      const fallback = registry.resolve(null, params.initialMask);
      if (fallback) fallback.influence.blendMode = "max";
      currentMask = fallback;
      setActiveMasks(fallback ? [fallback] : []);
      playing = false;
    };
    const play = () => {
      if (!params.maskTimeline.enabled) return;
      if (params.maskTimeline.steps.length === 0) return;
      playing = true;
    };
    const pause = () => {
      playing = false;
    };
    const update = (delta) => {
      if (!params.maskTimeline.enabled) return;
      if (!playing) return;
      if (params.maskTimeline.steps.length === 0) return;
      if (phase === "transition") {
        if (morphMask && !morphMask.isAlive()) {
          finalizeTransition();
        }
        return;
      }
      stateTimer += delta;
      const holdMs = params.maskTimeline.steps[currentStepIndex]?.holdMs ?? 0;
      if (stateTimer < holdMs) return;
      const nextStepIndex = getNextStepIndex();
      if (nextStepIndex === null) {
        playing = false;
        return;
      }
      startTransitionToStep(nextStepIndex);
    };
    reset();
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
      update,
      play,
      pause,
      reset,
      isPlaying() {
        return playing;
      },
      getCurrentStepIndex() {
        return currentStepIndex;
      }
    };
  }
  function releaseMorphResources(mask) {
    if ("releaseResources" in mask) {
      const releasable = mask;
      releasable.releaseResources?.();
    }
  }
  function resetMaskRevealIfSupported(mask) {
    if ("resetReveal" in mask) {
      const resettable = mask;
      resettable.resetReveal?.();
    }
  }

  // packages/effects/src/influences/HoverShape.ts
  function computeHoverFalloff(dx, dy, options) {
    const nx = Math.abs(dx) / options.radiusX;
    const ny = Math.abs(dy) / options.radiusY;
    const distance = Math.sqrt(nx * nx + ny * ny);
    if (distance >= 1) return 0;
    return 1 - smoothstep(0, 1, distance);
  }

  // packages/effects/src/entities/pixel-grid/internal/breathing-system.ts
  function buildBreathingCellContext(params) {
    const minOpacity = clamp(params.breathing.minOpacity, 0, 1);
    return {
      breathing: params.breathing,
      mouse: params.mouse,
      imageMaskWeightCache: params.imageMaskWeightCache,
      textMaskWeightCache: params.textMaskWeightCache,
      reactiveTime: params.reactiveTime,
      minOpacity,
      maxOpacity: clamp(params.breathing.maxOpacity, minOpacity, 1),
      speed: Math.max(0, params.breathing.speed),
      strength: clamp(params.breathing.strength, 0, 1)
    };
  }
  function applyBreathingToCell(buffer, index, ctx) {
    if (buffer.targetSize[index] <= 1e-3) return;
    let influenceWeight = 0;
    if (ctx.breathing.affectHover && ctx.mouse.inside) {
      const dx = buffer.x[index] - ctx.mouse.x;
      const dy = buffer.y[index] - ctx.mouse.y;
      const hoverWeight = computeHoverFalloff(dx, dy, {
        radiusX: ctx.breathing.radius,
        radiusY: ctx.breathing.radiusY
      });
      influenceWeight = Math.max(influenceWeight, hoverWeight);
    }
    if (ctx.breathing.affectImage) {
      influenceWeight = Math.max(influenceWeight, ctx.imageMaskWeightCache[index]);
    }
    if (ctx.breathing.affectText) {
      influenceWeight = Math.max(influenceWeight, ctx.textMaskWeightCache[index]);
    }
    if (influenceWeight <= 1e-3) return;
    const breathWave = getBreathFactor(buffer, index, ctx.reactiveTime, ctx.speed);
    const randomSlice = Math.floor(ctx.reactiveTime * 1e-3 * ctx.speed * 2);
    const seed = Math.sin((index + 1) * 12.9898 + randomSlice * 78.233) * 43758.5453;
    const randomPulse = seed - Math.floor(seed);
    const wave = clamp(breathWave * 0.65 + randomPulse * 0.35, 0, 1);
    const breathOpacity = ctx.minOpacity + (ctx.maxOpacity - ctx.minOpacity) * wave;
    const mix = clamp(influenceWeight * ctx.strength, 0, 1);
    buffer.opacity[index] = 1 + (breathOpacity - 1) * mix;
  }
  function applyBreathingSystem(params) {
    if (!params.breathing.enabled) return;
    const ctx = buildBreathingCellContext(params);
    for (let i = 0; i < params.buffer.count; i++) {
      applyBreathingToCell(params.buffer, i, ctx);
    }
  }

  // packages/effects/src/entities/pixel-grid/internal/render-pass.ts
  function renderPixelCells(renderer, buffer, minRenderableSize = 0.5, viewport, alpha = 1) {
    const ctx = renderer.getContext();
    const renderAlpha = Math.max(0, Math.min(1, alpha));
    const gap = buffer.gap;
    let currentColor = "";
    let currentOpacity = -1;
    for (let i = 0; i < buffer.count; i++) {
      const previousSize = buffer.previousSize[i];
      const size = previousSize + (buffer.size[i] - previousSize) * renderAlpha;
      if (size <= minRenderableSize) continue;
      const previousOffsetX = buffer.previousOffsetX[i];
      const offsetX = previousOffsetX + (buffer.offsetX[i] - previousOffsetX) * renderAlpha;
      const previousOffsetY = buffer.previousOffsetY[i];
      const offsetY = previousOffsetY + (buffer.offsetY[i] - previousOffsetY) * renderAlpha;
      const previousOpacity = buffer.previousOpacity[i];
      const opacity = previousOpacity + (buffer.opacity[i] - previousOpacity) * renderAlpha;
      const offset = (gap - size) * 0.5;
      const drawX = buffer.x[i] + offsetX + offset;
      const drawY = buffer.y[i] + offsetY + offset;
      if (viewport) {
        const drawMaxX = drawX + size;
        const drawMaxY = drawY + size;
        if (drawMaxX < viewport.minX || drawX > viewport.maxX || drawMaxY < viewport.minY || drawY > viewport.maxY) {
          continue;
        }
      }
      const color = buffer.color[i];
      if (color !== currentColor) {
        currentColor = color;
        ctx.fillStyle = currentColor;
      }
      if (opacity !== currentOpacity) {
        currentOpacity = opacity;
        ctx.globalAlpha = currentOpacity;
      }
      const drawSize = size | 0;
      if (drawSize <= 0) continue;
      ctx.fillRect(
        drawX | 0,
        drawY | 0,
        drawSize,
        drawSize
      );
    }
    if (currentOpacity !== 1) {
      ctx.globalAlpha = 1;
    }
  }

  // packages/effects/src/entities/pixel-grid/internal/update-pipeline.ts
  function runPixelGridUpdatePipeline(params) {
    params.runtime.reactiveTime += params.delta;
    params.influenceManager.update(params.delta);
    compactAliveRipples(
      params.runtime.activeRipples,
      params.runtime.recycledRipples
    );
    params.maskState.update(params.delta);
    const recomputeMaskCache = params.prepareMaskWeightRecompute();
    for (let i = 0; i < params.buffer.count; i++) {
      resetCell(params.buffer, i);
      if (recomputeMaskCache) params.writeCellMaskWeights(params.buffer, i);
    }
    params.influenceManager.apply(
      params.buffer,
      params.getCellIndex
    );
    params.applyHoverBreathingAndRipple();
    params.applyPostEffects();
    for (let i = 0; i < params.buffer.count; i++) {
      updateCell(params.buffer, i, params.expandEase);
    }
  }

  // packages/effects/src/influences/HoverInfluence.ts
  var HoverInfluence = class {
    constructor(engine, radius, breathSpeed, strength) {
      this.engine = engine;
      this.radius = radius;
      this.breathSpeed = breathSpeed;
      this.strength = strength;
      this.priority = 5;
      this.blendMode = "add";
    }
    update(_delta = 0) {
      void _delta;
      void this.breathSpeed;
    }
    isAlive() {
      return true;
    }
    getBounds() {
      const { x, y } = this.engine.mouse;
      return {
        minX: x - this.radius,
        maxX: x + this.radius,
        minY: y - this.radius,
        maxY: y + this.radius
      };
    }
    getInfluence(x, y, maxSize) {
      const { x: mx, y: my } = this.engine.mouse;
      const dx = x - mx;
      const dy = y - my;
      const falloff = computeHoverFalloff(dx, dy, {
        radiusX: this.radius,
        radiusY: this.radius
      });
      if (falloff <= 0) return 0;
      return falloff * maxSize * this.strength;
    }
  };

  // packages/effects/src/influences/OrganicNoiseInfluence.ts
  var PERLIN_BASE_FREQUENCY = 0.015;
  var CELLS_BASE_FREQUENCY = 0.02;
  var TURBULENCE_BASE_FREQUENCY = 0.015;
  var OrganicNoiseInfluence = class {
    constructor(centerX, centerY, radius, strength, speed, pattern = "waves", scale = 1, position = "center", falloff = "radial", seed = DEFAULT_NOISE_SEED, engine) {
      this.centerX = centerX;
      this.centerY = centerY;
      this.radius = radius;
      this.strength = strength;
      this.speed = speed;
      this.pattern = pattern;
      this.scale = scale;
      this.position = position;
      this.falloff = falloff;
      this.seed = seed;
      this.engine = engine;
      this.priority = 1;
      this.blendMode = "add";
      this.time = 0;
    }
    update(delta) {
      this.time += delta * this.speed;
    }
    isAlive() {
      return true;
    }
    // "follow-mouse" reads engine.mouse fresh every call (no caching), same contract as
    // HoverInfluence -- silently falls back to the fixed center if no engine was passed (a
    // real, reachable case for a consumer constructing this class directly).
    getCenter() {
      if (this.position === "follow-mouse" && this.engine) {
        return [this.engine.mouse.x, this.engine.mouse.y];
      }
      return [this.centerX, this.centerY];
    }
    getBounds() {
      if (this.falloff === "none") {
        return { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity };
      }
      const [cx, cy] = this.getCenter();
      return {
        minX: cx - this.radius,
        maxX: cx + this.radius,
        minY: cy - this.radius,
        maxY: cy + this.radius
      };
    }
    noise(x, y) {
      switch (this.pattern) {
        case "perlin":
          return perlinNoise2D(
            x * PERLIN_BASE_FREQUENCY * this.scale + this.time,
            y * PERLIN_BASE_FREQUENCY * this.scale + this.time * 0.7,
            this.seed
          );
        case "cells":
          return cellularNoise2D(
            x * CELLS_BASE_FREQUENCY * this.scale + this.time,
            y * CELLS_BASE_FREQUENCY * this.scale + this.time * 0.7,
            this.seed
          );
        case "turbulence":
          return turbulenceNoise2D(
            x * TURBULENCE_BASE_FREQUENCY * this.scale + this.time,
            y * TURBULENCE_BASE_FREQUENCY * this.scale + this.time * 0.7,
            TURBULENCE_OCTAVES,
            this.seed
          );
        case "waves":
        default: {
          const n = Math.sin(x * 0.03 * this.scale + this.time) * Math.cos(y * 0.04 * this.scale - this.time * 0.7) + Math.sin((x + y) * 0.02 * this.scale + this.time * 0.5);
          return 0.5 + 0.5 * (n / 2);
        }
      }
    }
    getInfluence(x, y, maxSize) {
      const noiseValue = this.noise(x, y);
      if (this.falloff === "none") {
        return noiseValue * maxSize * this.strength;
      }
      const [cx, cy] = this.getCenter();
      const dx = x - cx;
      const dy = y - cy;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance > this.radius) return 0;
      const radial = 1 - smoothstep(0, this.radius, distance);
      return radial * noiseValue * maxSize * this.strength;
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/influence-setup.ts
  function setupBaseInfluences(params) {
    const hoverMode = params.hoverEffects.mode;
    if (params.options.hover && hoverMode === "classic") {
      params.influenceManager.add(
        new HoverInfluence(
          params.engine,
          params.hoverEffects.radius,
          params.config.breathSpeed,
          params.hoverEffects.strength
        )
      );
    }
    if (params.options.organic || params.organicNoise.enabled) {
      params.influenceManager.add(
        new OrganicNoiseInfluence(
          params.width * 0.5,
          params.height * 0.5,
          params.organicNoise.radius,
          params.organicNoise.strength,
          params.organicNoise.speed,
          params.organicNoise.pattern,
          params.organicNoise.scale,
          params.organicNoise.position,
          params.organicNoise.falloff,
          params.organicNoise.seed,
          params.engine
        )
      );
    }
    for (const layer of params.organicNoiseLayers) {
      if (!layer.enabled) continue;
      params.influenceManager.add(
        new OrganicNoiseInfluence(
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
          params.engine
        )
      );
    }
  }

  // packages/effects/src/entities/pixel-grid/internal/runtime-tuning.ts
  var DEFAULT_PIXEL_GRID_RUNTIME_TUNING = {
    compressionStrength: 2.5,
    enableSmoothing: true,
    smoothingRadius: 1
  };

  // packages/effects/src/entities/pixel-grid/internal/mask-weight-cache.ts
  function createMaskWeightCacheCoordinator(params) {
    let maskCacheIsZeroed = true;
    let planImageMask = null;
    let planTextMask = null;
    let planMorphMask = null;
    const zeroCaches = () => {
      if (maskCacheIsZeroed) return;
      params.runtime.activeMaskWeightCache.fill(0);
      params.runtime.imageMaskWeightCache.fill(0);
      params.runtime.textMaskWeightCache.fill(0);
      maskCacheIsZeroed = true;
    };
    const hasAnyMaskSources = () => params.maskState.imageMask !== null || params.maskState.textMask !== null || params.maskState.morphMask !== null;
    const shouldRecompute = () => {
      const needsMaskScope = params.hoverEffects.interactionScope === "imageMask" && (params.influenceOptions.hover && params.hoverEffects.mode === "reactive" || params.influenceOptions.ripple && params.rippleEffects.enabled && params.runtime.activeRipples.length > 0);
      const needsBreathingMasks = params.breathing.enabled && (params.breathing.affectImage || params.breathing.affectText);
      const needsMaskWeights = needsMaskScope || needsBreathingMasks;
      if (!needsMaskWeights) return false;
      if (!hasAnyMaskSources()) {
        zeroCaches();
        return false;
      }
      return true;
    };
    const writeCellMaskWeightsWith = (buffer, index, imageMask, textMask, morphMask) => {
      const x = buffer.x[index];
      const y = buffer.y[index];
      const image = imageMask ? imageMask.getInfluence(x, y, 1) : 0;
      const text = textMask ? textMask.getInfluence(x, y, 1) : 0;
      const morph = morphMask ? morphMask.getInfluence(x, y, 1) : 0;
      const textOrMorph = Math.max(text, morph);
      params.runtime.imageMaskWeightCache[index] = image;
      params.runtime.textMaskWeightCache[index] = textOrMorph;
      params.runtime.activeMaskWeightCache[index] = Math.max(image, textOrMorph);
    };
    const recompute = () => {
      const imageMask = params.maskState.imageMask;
      const textMask = params.maskState.textMask;
      const morphMask = params.maskState.morphMask;
      if (!imageMask && !textMask && !morphMask) {
        zeroCaches();
        return;
      }
      for (let i = 0; i < params.buffer.count; i++) {
        writeCellMaskWeightsWith(params.buffer, i, imageMask, textMask, morphMask);
      }
      maskCacheIsZeroed = false;
    };
    const prepareRecompute = () => {
      if (!shouldRecompute()) return false;
      planImageMask = params.maskState.imageMask;
      planTextMask = params.maskState.textMask;
      planMorphMask = params.maskState.morphMask;
      maskCacheIsZeroed = false;
      return true;
    };
    const writeCellMaskWeights = (buffer, index) => {
      writeCellMaskWeightsWith(buffer, index, planImageMask, planTextMask, planMorphMask);
    };
    return {
      shouldRecompute,
      recompute,
      prepareRecompute,
      writeCellMaskWeights
    };
  }

  // packages/effects/src/entities/pixel-grid/internal/cell-count-guard.ts
  function resolveGuardedGridDimensions(width, height, gap, maxCells) {
    const initialColumns = Math.ceil(width / gap);
    const initialRows = Math.ceil(height / gap);
    const estimatedCells = initialColumns * initialRows;
    if (estimatedCells <= maxCells) {
      return { gap, columns: initialColumns, rows: initialRows, clamped: false, warnings: [] };
    }
    let adjustedGap = gap * Math.sqrt(estimatedCells / maxCells);
    let columns = Math.ceil(width / adjustedGap);
    let rows = Math.ceil(height / adjustedGap);
    for (let i = 0; i < 8 && columns * rows > maxCells; i++) {
      adjustedGap *= 1.05;
      columns = Math.ceil(width / adjustedGap);
      rows = Math.ceil(height / adjustedGap);
    }
    return {
      gap: adjustedGap,
      columns,
      rows,
      clamped: true,
      warnings: [
        `Estimated cell count (${estimatedCells} = ${initialColumns}x${initialRows} at gap=${gap}) exceeds the performance safety cap of ${maxCells} cells for the current performance.detail tier. Increasing the effective gap to ${adjustedGap.toFixed(2)} (${columns}x${rows} = ${columns * rows} cells) to avoid excessive per-frame update cost. Pass a larger "gap" explicitly, reduce the canvas size, or raise performance.detail if you need a denser grid than this tier allows.`
      ]
    };
  }

  // packages/effects/src/entities/pixel-grid/internal/effects/palette-cycle-effect.ts
  var PaletteCycleEffect = class {
    constructor(options, buffer) {
      this.options = options;
      this.id = "palette-cycle";
      // Runs last: its activeOnly scope gate reads targetSize, which by this point reflects
      // both PixelDissolveEffect's (order 10) and ShockwaveBurstEffect's (order 20) mutations --
      // e.g. a cell revealed by a passing shockwave becomes eligible for palette-cycling in the
      // same frame. Was an accidental tie with ShockwaveBurstEffect (both order 20, broken only
      // by push order + Array.sort's stability) until this was made explicit.
      this.order = 30;
      this.phase = 0;
      this.palette = options.palette;
      this.baseIndices = new Uint32Array(buffer.count);
      const paletteIndexByColor = /* @__PURE__ */ new Map();
      for (let i = 0; i < this.palette.length; i++) {
        if (!paletteIndexByColor.has(this.palette[i])) {
          paletteIndexByColor.set(this.palette[i], i);
        }
      }
      for (let i = 0; i < buffer.count; i++) {
        const baseColorIndex = paletteIndexByColor.get(buffer.baseColor[i]);
        this.baseIndices[i] = baseColorIndex ?? i % Math.max(1, this.palette.length);
      }
    }
    update(delta) {
      this.phase += delta * 1e-3 * this.options.speed;
    }
    apply(buffer) {
      if (this.palette.length < 2) return;
      const threshold = this.options.activationThreshold;
      const shift = Math.floor(this.phase * this.palette.length) % this.palette.length;
      for (let i = 0; i < buffer.count; i++) {
        if (this.options.scope === "activeOnly" && buffer.targetSize[i] <= threshold) {
          continue;
        }
        const colorIndex = (this.baseIndices[i] + shift) % this.palette.length;
        buffer.color[i] = this.palette[colorIndex];
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/pixel-dissolve-effect.ts
  var PixelDissolveEffect = class {
    constructor(options) {
      this.options = options;
      this.id = "pixel-dissolve";
      this.order = 10;
      this.phase = 0;
    }
    update(delta) {
      this.phase += delta * 1e-3 * this.options.speed;
    }
    apply(buffer) {
      const amount = this.options.amount;
      if (amount <= 0) return;
      const threshold = this.options.activationThreshold;
      const scope = this.options.scope;
      const time = this.phase;
      for (let i = 0; i < buffer.count; i++) {
        const isActive = buffer.targetSize[i] > threshold;
        if (scope === "activeOnly" && !isActive) {
          continue;
        }
        const noise = hash(i, time);
        if (noise >= amount) continue;
        buffer.targetSize[i] *= 0.15;
        buffer.opacity[i] *= 0.25;
      }
    }
  };
  function hash(index, time) {
    const value = Math.sin((index + 1) * 12.9898 + time * 78.233) * 43758.5453;
    return value - Math.floor(value);
  }

  // packages/effects/src/entities/pixel-grid/internal/effects/shockwave-burst-effect.ts
  var ShockwaveBurstEffect = class {
    constructor(options, buffer, pointer) {
      this.options = options;
      this.pointer = pointer;
      this.id = "shockwave-burst";
      // Must run after PixelDissolveEffect (order 10), which mutates targetSize before this
      // effect reads it for its own scope gate, and before PaletteCycleEffect (order 30), whose
      // activeOnly scope gate is meant to see this effect's targetSize/opacity boost.
      this.order = 20;
      this.bursts = [];
      this.prevDown = false;
      this.prevInside = false;
      let maxX = 0;
      let maxY = 0;
      for (let i = 0; i < buffer.count; i++) {
        if (buffer.x[i] > maxX) maxX = buffer.x[i];
        if (buffer.y[i] > maxY) maxY = buffer.y[i];
      }
      this.maxRadius = Math.hypot(maxX, maxY) + this.options.thickness * 2;
    }
    update(delta) {
      const shouldTriggerOnDown = this.options.triggerMode === "pointerDown" || this.options.triggerMode === "both";
      const shouldTriggerOnEnter = this.options.triggerMode === "hoverEnter" || this.options.triggerMode === "both";
      if (this.pointer.inside && shouldTriggerOnDown && this.pointer.down && !this.prevDown) {
        this.spawn(this.pointer.x, this.pointer.y);
      }
      if (this.pointer.inside && shouldTriggerOnEnter && !this.prevInside) {
        this.spawn(this.pointer.x, this.pointer.y);
      }
      this.prevDown = this.pointer.down;
      this.prevInside = this.pointer.inside;
      const growth = delta * 1e-3 * this.options.speed * 240;
      let write = 0;
      for (let i = 0; i < this.bursts.length; i++) {
        const burst = this.bursts[i];
        burst.radius += growth;
        if (burst.radius <= this.maxRadius) {
          this.bursts[write++] = burst;
        }
      }
      this.bursts.length = write;
    }
    apply(buffer) {
      if (this.bursts.length === 0) return;
      const thickness = this.options.thickness;
      const threshold = this.options.activationThreshold;
      const scope = this.options.scope;
      const strength = this.options.strength;
      const maxSize = buffer.maxSize;
      for (let i = 0; i < buffer.count; i++) {
        const isActive = buffer.targetSize[i] > threshold;
        if (scope === "activeOnly" && !isActive) continue;
        let wavePeak = 0;
        for (let b = 0; b < this.bursts.length; b++) {
          const burst = this.bursts[b];
          const dx = buffer.x[i] - burst.x;
          const dy = buffer.y[i] - burst.y;
          const distance = Math.hypot(dx, dy);
          const diff = Math.abs(distance - burst.radius);
          if (diff > thickness) continue;
          const wave = 1 - diff / thickness;
          if (wave > wavePeak) wavePeak = wave;
        }
        if (wavePeak <= 0) continue;
        const boosted = buffer.targetSize[i] + maxSize * strength * wavePeak;
        buffer.targetSize[i] = Math.min(maxSize, boosted);
        const opacityBoost = 0.45 + wavePeak * 0.55;
        if (opacityBoost > buffer.opacity[i]) {
          buffer.opacity[i] = opacityBoost;
        }
      }
    }
    spawn(x, y) {
      if (this.bursts.length >= this.options.maxBursts) {
        this.bursts.shift();
      }
      this.bursts.push({ x, y, radius: 0 });
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/wave-wobble-effect.ts
  var WaveWobbleEffect = class {
    constructor(options) {
      this.options = options;
      this.id = "wave-wobble";
      // Pure offsetX/offsetY effect; placed after the 3 pre-existing effects (10/20/30) purely to
      // avoid touching their established order values -- no real field/read-after-write
      // dependency with any of them.
      this.order = 35;
      this.time = 0;
    }
    update(delta) {
      this.time += delta * 1e-3 * this.options.speed;
    }
    apply(buffer) {
      const { amplitude, frequency, direction, scope, activationThreshold } = this.options;
      if (amplitude === 0) return;
      const affectX = direction !== "vertical";
      const affectY = direction !== "horizontal";
      for (let i = 0; i < buffer.count; i++) {
        if (scope === "activeOnly" && buffer.targetSize[i] <= activationThreshold) continue;
        const phase = buffer.x[i] * frequency + buffer.y[i] * frequency * 0.6 + this.time;
        if (affectX) buffer.offsetX[i] += Math.sin(phase) * amplitude;
        if (affectY) buffer.offsetY[i] += Math.cos(phase * 0.85) * amplitude;
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/cursor-spotlight-effect.ts
  var CursorSpotlightEffect = class {
    constructor(options, pointer) {
      this.options = options;
      this.pointer = pointer;
      this.id = "cursor-spotlight";
      // Runs last: dims final opacity regardless of what any earlier post-effect (e.g.
      // ShockwaveBurstEffect's opacity boost) already wrote this frame.
      this.order = 50;
    }
    update() {
    }
    apply(buffer) {
      if (!this.pointer.inside) return;
      const { radius, falloff, minOpacity } = this.options;
      const outer = radius + falloff;
      for (let i = 0; i < buffer.count; i++) {
        const dx = buffer.x[i] - this.pointer.x;
        const dy = buffer.y[i] - this.pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= radius) continue;
        const t = falloff > 0 ? smoothstep(radius, outer, dist) : 1;
        buffer.opacity[i] *= 1 - t * (1 - minOpacity);
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/chromatic-breathing-effect.ts
  var ChromaticBreathingEffect = class {
    constructor(options) {
      this.options = options;
      this.id = "chromatic-breathing";
      // After paletteCycle (30): if both are enabled, this wins on `color` for the same cell in
      // the same frame (last-write-wins, documented in API.md).
      this.order = 40;
      this.elapsed = 0;
      this.palette = options.palette;
    }
    update(delta) {
      this.elapsed += delta;
    }
    apply(buffer) {
      if (this.palette.length < 2) return;
      const { speed, scope, activationThreshold } = this.options;
      for (let i = 0; i < buffer.count; i++) {
        if (scope === "activeOnly" && buffer.targetSize[i] <= activationThreshold) continue;
        const wave = getBreathFactor(buffer, i, this.elapsed, speed);
        const index = Math.min(this.palette.length - 1, Math.floor(wave * this.palette.length));
        buffer.color[i] = this.palette[index];
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/scan-line-reveal-effect.ts
  var ScanLineRevealEffect = class {
    constructor(options, buffer) {
      this.options = options;
      this.id = "scan-line-reveal";
      // Before shockwaveBurst/paletteCycle: this decides which cells are structurally "on", like
      // dissolve -- downstream activeOnly gates should see the reveal.
      this.order = 12;
      const coords = options.direction === "horizontal" ? buffer.x : buffer.y;
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i < buffer.count; i++) {
        if (coords[i] < min) min = coords[i];
        if (coords[i] > max) max = coords[i];
      }
      this.minCoord = Number.isFinite(min) ? min : 0;
      this.maxCoord = Number.isFinite(max) ? max : 0;
      this.position = this.minCoord - options.bandWidth;
    }
    update(delta) {
      this.position += delta * 1e-3 * this.options.speed;
      const end = this.maxCoord + this.options.bandWidth;
      if (this.position > end) {
        this.position = this.options.loop ? this.minCoord - this.options.bandWidth : end;
      }
    }
    apply(buffer) {
      const { direction, bandWidth } = this.options;
      const coords = direction === "horizontal" ? buffer.x : buffer.y;
      for (let i = 0; i < buffer.count; i++) {
        const behind = this.position - coords[i];
        if (behind <= 0) continue;
        const t = behind >= bandWidth ? 1 : smoothstep(0, bandWidth, behind);
        const revealed = buffer.maxSize * t;
        if (revealed > buffer.targetSize[i]) buffer.targetSize[i] = revealed;
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/magnetic-trail-effect.ts
  var MagneticTrailEffect = class {
    constructor(options, pointer) {
      this.options = options;
      this.pointer = pointer;
      this.id = "magnetic-trail";
      // Next to waveWobble (35): both pure offset/motion effects.
      this.order = 37;
      this.points = [];
      this.sinceLastSample = 0;
    }
    update(delta) {
      this.sinceLastSample += delta;
      if (this.pointer.inside && this.sinceLastSample >= this.options.sampleIntervalMs) {
        this.sinceLastSample = 0;
        if (this.points.length >= this.options.maxPoints) this.points.shift();
        this.points.push({ x: this.pointer.x, y: this.pointer.y, age: 0 });
      }
      let write = 0;
      for (let i = 0; i < this.points.length; i++) {
        const point = this.points[i];
        point.age += delta;
        if (point.age <= this.options.lifetimeMs) this.points[write++] = point;
      }
      this.points.length = write;
    }
    apply(buffer) {
      if (this.points.length === 0) return;
      const { radius, strength, lifetimeMs, scope, activationThreshold } = this.options;
      for (let i = 0; i < buffer.count; i++) {
        if (scope === "activeOnly" && buffer.targetSize[i] <= activationThreshold) continue;
        let pullX = 0;
        let pullY = 0;
        let peakOpacity = 0;
        for (let p = 0; p < this.points.length; p++) {
          const point = this.points[p];
          const dx = point.x - buffer.x[i];
          const dy = point.y - buffer.y[i];
          const falloff = computeHoverFalloff(dx, dy, { radiusX: radius, radiusY: radius });
          if (falloff <= 0) continue;
          const decay = 1 - point.age / lifetimeMs;
          const len = Math.sqrt(dx * dx + dy * dy) || 1;
          const pull = strength * falloff * decay;
          pullX += dx / len * pull;
          pullY += dy / len * pull;
          const opacityHere = falloff * decay;
          if (opacityHere > peakOpacity) peakOpacity = opacityHere;
        }
        if (pullX === 0 && pullY === 0) continue;
        buffer.offsetX[i] += pullX;
        buffer.offsetY[i] += pullY;
        const opacityBoost = 0.4 + peakOpacity * 0.6;
        if (opacityBoost > buffer.opacity[i]) buffer.opacity[i] = opacityBoost;
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/glitch-rgb-split-effect.ts
  var GlitchRgbSplitEffect = class {
    constructor(options, pointer) {
      this.options = options;
      this.pointer = pointer;
      this.id = "glitch-rgb-split";
      // Next to chromaticBreathing (40): both color-writing, glitch should interrupt/read the
      // calmer cycle rather than the other way around.
      this.order = 42;
      this.bursts = [];
      this.prevDown = false;
      this.prevInside = false;
    }
    update(delta) {
      const shouldTriggerOnDown = this.options.triggerMode === "pointerDown" || this.options.triggerMode === "both";
      const shouldTriggerOnEnter = this.options.triggerMode === "hoverEnter" || this.options.triggerMode === "both";
      if (this.pointer.inside && shouldTriggerOnDown && this.pointer.down && !this.prevDown) {
        this.spawn();
      }
      if (this.pointer.inside && shouldTriggerOnEnter && !this.prevInside) {
        this.spawn();
      }
      this.prevDown = this.pointer.down;
      this.prevInside = this.pointer.inside;
      let write = 0;
      for (let i = 0; i < this.bursts.length; i++) {
        const burst = this.bursts[i];
        burst.age += delta;
        if (burst.age <= this.options.durationMs) this.bursts[write++] = burst;
      }
      this.bursts.length = write;
    }
    apply(buffer) {
      if (this.bursts.length === 0 || buffer.count === 0) return;
      const { radius, jitterAmount, durationMs, scope, activationThreshold } = this.options;
      for (let i = 0; i < buffer.count; i++) {
        if (scope === "activeOnly" && buffer.targetSize[i] <= activationThreshold) continue;
        let strongest = 0;
        let sourceAge = 0;
        for (let b = 0; b < this.bursts.length; b++) {
          const burst = this.bursts[b];
          const dx = buffer.x[i] - burst.x;
          const dy = buffer.y[i] - burst.y;
          if (Math.hypot(dx, dy) > radius) continue;
          const t = 1 - burst.age / durationMs;
          if (t > strongest) {
            strongest = t;
            sourceAge = burst.age;
          }
        }
        if (strongest <= 0) continue;
        const jitter = (hash2(i, sourceAge) - 0.5) * 2 * jitterAmount * strongest;
        buffer.offsetX[i] += jitter;
        const swapOffset = 1 + Math.floor(hash2(i, sourceAge + 1) * 7);
        buffer.color[i] = buffer.baseColor[(i + swapOffset) % buffer.count];
      }
    }
    spawn() {
      if (this.bursts.length >= this.options.maxBursts) this.bursts.shift();
      this.bursts.push({ x: this.pointer.x, y: this.pointer.y, age: 0 });
    }
  };
  function hash2(index, time) {
    const value = Math.sin((index + 1) * 12.9898 + time * 78.233) * 43758.5453;
    return value - Math.floor(value);
  }

  // packages/effects/src/entities/pixel-grid/internal/effects/gravity-fall-apart-effect.ts
  var GravityFallApartEffect = class {
    constructor(options, buffer) {
      this.options = options;
      this.id = "gravity-fall-apart";
      // Late: needs to see the final targetSize decision from every upstream system to correctly
      // detect "just deactivated".
      this.order = 45;
      this.delta = 0;
      this.prevTargetSize = new Float32Array(buffer.count);
      this.fallElapsed = new Float32Array(buffer.count).fill(-1);
      this.fallVelocity = new Float32Array(buffer.count);
      this.fallDistance = new Float32Array(buffer.count);
      this.fallStartSize = new Float32Array(buffer.count);
    }
    update(delta) {
      this.delta = delta;
    }
    apply(buffer) {
      const { gravity, fallDurationMs, activationThreshold } = this.options;
      for (let i = 0; i < buffer.count; i++) {
        const currentTargetSize = buffer.targetSize[i];
        if (this.fallElapsed[i] < 0) {
          if (this.prevTargetSize[i] > activationThreshold && currentTargetSize <= activationThreshold) {
            this.fallElapsed[i] = 0;
            this.fallVelocity[i] = 0;
            this.fallDistance[i] = 0;
            this.fallStartSize[i] = this.prevTargetSize[i];
          }
        }
        if (this.fallElapsed[i] >= 0) {
          this.fallElapsed[i] += this.delta;
          if (this.fallElapsed[i] >= fallDurationMs) {
            this.fallElapsed[i] = -1;
          } else {
            this.fallVelocity[i] += gravity * this.delta;
            this.fallDistance[i] += this.fallVelocity[i] * this.delta;
            const progress = this.fallElapsed[i] / fallDurationMs;
            const sizeRemaining = this.fallStartSize[i] * (1 - progress);
            if (sizeRemaining > buffer.targetSize[i]) buffer.targetSize[i] = sizeRemaining;
            buffer.offsetY[i] += this.fallDistance[i];
            buffer.opacity[i] *= 1 - progress;
          }
        }
        this.prevTargetSize[i] = currentTargetSize;
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/constellation-connect-effect.ts
  var ConstellationConnectEffect = class {
    constructor(options, pointer) {
      this.options = options;
      this.pointer = pointer;
      this.id = "constellation-connect";
      // Right before cursorSpotlight (50): its final dim still applies over this effect's
      // opacity boost.
      this.order = 48;
      this.candidateIndices = [];
    }
    update() {
    }
    apply(buffer) {
      if (!this.pointer.inside) return;
      const { radius, linkDistance, maxCandidates, strength, activationThreshold } = this.options;
      this.candidateIndices.length = 0;
      for (let i = 0; i < buffer.count && this.candidateIndices.length < maxCandidates; i++) {
        if (buffer.targetSize[i] <= activationThreshold) continue;
        const dx = buffer.x[i] - this.pointer.x;
        const dy = buffer.y[i] - this.pointer.y;
        if (dx * dx + dy * dy <= radius * radius) this.candidateIndices.push(i);
      }
      const count = this.candidateIndices.length;
      if (count < 2) return;
      for (let a = 0; a < count; a++) {
        const indexA = this.candidateIndices[a];
        let linkScore = 0;
        for (let b = 0; b < count; b++) {
          if (a === b) continue;
          const indexB = this.candidateIndices[b];
          const dx = buffer.x[indexA] - buffer.x[indexB];
          const dy = buffer.y[indexA] - buffer.y[indexB];
          const dist = Math.hypot(dx, dy);
          if (dist <= linkDistance) linkScore += 1 - dist / linkDistance;
        }
        const t = clamp(linkScore / 4, 0, 1) * strength;
        const opacityBoost = 0.5 + 0.5 * t;
        if (opacityBoost > buffer.opacity[indexA]) buffer.opacity[indexA] = opacityBoost;
      }
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/effects/pipeline.ts
  function createPixelGridEffectsPipeline(params) {
    const pipelineEffects = [];
    if (params.effects.dissolve.enabled) {
      pipelineEffects.push(
        new PixelDissolveEffect(params.effects.dissolve)
      );
    }
    if (params.effects.shockwaveBurst.enabled) {
      pipelineEffects.push(
        new ShockwaveBurstEffect(
          params.effects.shockwaveBurst,
          params.buffer,
          params.pointer
        )
      );
    }
    if (params.effects.paletteCycle.enabled) {
      pipelineEffects.push(
        new PaletteCycleEffect(params.effects.paletteCycle, params.buffer)
      );
    }
    if (params.effects.waveWobble.enabled) {
      pipelineEffects.push(new WaveWobbleEffect(params.effects.waveWobble));
    }
    if (params.effects.cursorSpotlight.enabled) {
      pipelineEffects.push(
        new CursorSpotlightEffect(params.effects.cursorSpotlight, params.pointer)
      );
    }
    if (params.effects.chromaticBreathing.enabled) {
      pipelineEffects.push(new ChromaticBreathingEffect(params.effects.chromaticBreathing));
    }
    if (params.effects.scanLineReveal.enabled) {
      pipelineEffects.push(
        new ScanLineRevealEffect(params.effects.scanLineReveal, params.buffer)
      );
    }
    if (params.effects.magneticTrail.enabled) {
      pipelineEffects.push(
        new MagneticTrailEffect(params.effects.magneticTrail, params.pointer)
      );
    }
    if (params.effects.glitchRgbSplit.enabled) {
      pipelineEffects.push(
        new GlitchRgbSplitEffect(params.effects.glitchRgbSplit, params.pointer)
      );
    }
    if (params.effects.gravityFallApart.enabled) {
      pipelineEffects.push(
        new GravityFallApartEffect(params.effects.gravityFallApart, params.buffer)
      );
    }
    if (params.effects.constellationConnect.enabled) {
      pipelineEffects.push(
        new ConstellationConnectEffect(params.effects.constellationConnect, params.pointer)
      );
    }
    pipelineEffects.sort((a, b) => a.order - b.order);
    return {
      update(delta) {
        for (let i = 0; i < pipelineEffects.length; i++) {
          pipelineEffects[i].update(delta);
        }
      },
      apply(buffer) {
        for (let i = 0; i < pipelineEffects.length; i++) {
          pipelineEffects[i].apply(buffer);
        }
      },
      dispose() {
        for (let i = 0; i < pipelineEffects.length; i++) {
          pipelineEffects[i].dispose?.();
        }
      }
    };
  }

  // packages/effects/src/entities/pixel-grid/internal/reactive-effects.ts
  var DEFAULT_MULTIPLIERS = { deactivate: 1, displace: 1, jitter: 1 };
  var rowRangeScratch = new Float64Array(4);
  function getHoverWeight(buffer, index, mouse, hoverEffects) {
    if (!mouse.inside) return 0;
    const dx = buffer.x[index] - mouse.x;
    const dy = buffer.y[index] - mouse.y;
    return computeHoverFalloff(dx, dy, {
      radiusX: hoverEffects.radius,
      radiusY: hoverEffects.radius
    });
  }
  function applyMagneticHoverToCell(options) {
    const magnetic = options.hoverEffects.magnetic;
    if (!magnetic.enabled) return;
    const dx = options.originX - options.buffer.x[options.index];
    const dy = options.originY - options.buffer.y[options.index];
    const radius = magnetic.radius;
    const falloff = computeHoverFalloff(dx, dy, {
      radiusX: radius,
      radiusY: radius
    });
    if (falloff <= 0) return;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const direction = magnetic.mode === "attract" ? 1 : -1;
    const pull = magnetic.strength * falloff * direction;
    options.buffer.offsetX[options.index] += dx / len * pull;
    options.buffer.offsetY[options.index] += dy / len * pull;
  }
  function shouldAffectCell(scope, targetSize, activeMaskWeight) {
    if (scope === "all") return true;
    if (scope === "activeOnly") return targetSize > 1e-3;
    return activeMaskWeight > 0.05;
  }
  function applyReactiveEffectsToCell(options) {
    const strength = Math.max(0, options.interaction);
    if (strength <= 0) return;
    const multipliers = options.multipliers ?? DEFAULT_MULTIPLIERS;
    const deactivate = options.hoverEffects.deactivate * multipliers.deactivate;
    const displace = options.hoverEffects.displace * multipliers.displace;
    const jitter = options.hoverEffects.jitter * multipliers.jitter;
    const { buffer, index } = options;
    if (deactivate > 0) {
      buffer.targetSize[index] *= Math.max(0, 1 - deactivate * strength);
    }
    if (displace > 0) {
      const dx = buffer.x[index] - options.originX;
      const dy = buffer.y[index] - options.originY;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const dirX = dx / len;
      const dirY = dy / len;
      const noise = Math.sin((index + 1) * 12.9898 + options.reactiveTime * 0.01) * 0.5 + 0.5;
      const jitterTerm = (noise - 0.5) * 2 * jitter * strength;
      buffer.offsetX[index] += dirX * displace * strength + jitterTerm;
      buffer.offsetY[index] += dirY * displace * strength - jitterTerm;
    }
    if (options.tintPalette.length > 0) {
      const normalized = Math.max(0, Math.min(0.999, strength));
      const colorIndex = Math.floor(normalized * options.tintPalette.length);
      buffer.color[index] = options.tintPalette[colorIndex];
    }
  }
  function applyReactiveRipple(params) {
    if (!params.rippleEffects.enabled) return;
    if (params.activeRipples.length === 0) return;
    const palette = params.rippleEffects.tintPalette.length > 0 ? params.rippleEffects.tintPalette : params.hoverEffects.tintPalette;
    for (let r = 0; r < params.activeRipples.length; r++) {
      const ripple = params.activeRipples[r];
      const bounds = ripple.getBounds();
      const minCol = Math.max(0, Math.floor(bounds.minX * params.inverseGap));
      const maxCol = Math.min(params.columns - 1, Math.floor(bounds.maxX * params.inverseGap));
      const minRow = Math.max(0, Math.floor(bounds.minY * params.inverseGap));
      const maxRow = Math.min(params.rows - 1, Math.floor(bounds.maxY * params.inverseGap));
      for (let row = minRow; row <= maxRow; row++) {
        const worldY = row * params.gap;
        const count = ripple.getRowRange(worldY, rowRangeScratch);
        for (let p = 0; p < count; p++) {
          const colStart = Math.max(minCol, Math.floor(rowRangeScratch[p * 2] * params.inverseGap));
          const colEnd = Math.min(maxCol, Math.floor(rowRangeScratch[p * 2 + 1] * params.inverseGap));
          for (let x = colStart; x <= colEnd; x++) {
            const index = params.getCellIndex(x, row);
            const { buffer } = params;
            if (!shouldAffectCell(params.hoverEffects.interactionScope, buffer.targetSize[index], params.activeMaskWeightCache[index])) {
              continue;
            }
            const factor = ripple.getRingFactorAt(buffer.x[index], buffer.y[index]);
            if (factor <= 0) continue;
            applyReactiveEffectsToCell({
              buffer,
              index,
              interaction: factor * params.hoverEffects.strength,
              originX: ripple.getOriginX(),
              originY: ripple.getOriginY(),
              reactiveTime: params.reactiveTime,
              hoverEffects: params.hoverEffects,
              tintPalette: palette,
              multipliers: {
                deactivate: params.rippleEffects.deactivateMultiplier,
                displace: params.rippleEffects.displaceMultiplier,
                jitter: params.rippleEffects.jitterMultiplier
              }
            });
          }
        }
      }
    }
  }

  // packages/effects/src/entities/pixel-grid/internal/interaction-coordinator.ts
  function applyHoverToCell(buffer, index, ctx) {
    if (!shouldAffectCell(
      ctx.hoverEffects.interactionScope,
      buffer.targetSize[index],
      ctx.runtime.activeMaskWeightCache[index]
    )) {
      return;
    }
    if (ctx.applyReactive) {
      const falloff = getHoverWeight(buffer, index, ctx.mouse, ctx.hoverEffects);
      if (falloff > 0) {
        applyReactiveEffectsToCell({
          buffer,
          index,
          interaction: falloff * ctx.hoverEffects.strength,
          originX: ctx.mouse.x,
          originY: ctx.mouse.y,
          reactiveTime: ctx.runtime.reactiveTime,
          hoverEffects: ctx.hoverEffects,
          tintPalette: ctx.hoverEffects.tintPalette
        });
      }
    }
    if (ctx.applyMagnetic) {
      applyMagneticHoverToCell({
        buffer,
        index,
        originX: ctx.mouse.x,
        originY: ctx.mouse.y,
        hoverEffects: ctx.hoverEffects
      });
    }
  }
  function applyHoverInteractionsPass(params) {
    if (!params.hoverEnabled || !params.mouse.inside) return;
    const applyReactive = params.hoverEffects.mode === "reactive";
    const applyMagnetic = params.hoverEffects.magnetic.enabled;
    if (!applyReactive && !applyMagnetic) return;
    const ctx = {
      runtime: params.runtime,
      hoverEffects: params.hoverEffects,
      mouse: params.mouse,
      applyReactive,
      applyMagnetic
    };
    for (let i = 0; i < params.buffer.count; i++) {
      applyHoverToCell(params.buffer, i, ctx);
    }
  }
  function applyHoverAndBreathingPass(params) {
    const hoverGateOpen = params.hoverEnabled && params.mouse.inside;
    const applyReactive = hoverGateOpen && params.hoverEffects.mode === "reactive";
    const applyMagnetic = hoverGateOpen && params.hoverEffects.magnetic.enabled;
    const hoverActive = applyReactive || applyMagnetic;
    const breathingActive = params.breathing.enabled;
    if (!hoverActive && !breathingActive) return;
    const hoverCtx = hoverActive ? {
      runtime: params.runtime,
      hoverEffects: params.hoverEffects,
      mouse: params.mouse,
      applyReactive,
      applyMagnetic
    } : null;
    const breathingCtx = breathingActive ? buildBreathingCellContext({
      breathing: params.breathing,
      mouse: params.mouse,
      imageMaskWeightCache: params.runtime.imageMaskWeightCache,
      textMaskWeightCache: params.runtime.textMaskWeightCache,
      reactiveTime: params.runtime.reactiveTime
    }) : null;
    for (let i = 0; i < params.buffer.count; i++) {
      if (hoverCtx) applyHoverToCell(params.buffer, i, hoverCtx);
      if (breathingCtx) applyBreathingToCell(params.buffer, i, breathingCtx);
    }
  }
  function applyReactiveRipplePass(params) {
    if (!params.rippleEnabled) return;
    applyReactiveRipple({
      buffer: params.buffer,
      activeRipples: params.runtime.activeRipples,
      gap: params.gap,
      inverseGap: params.inverseGap,
      columns: params.columns,
      rows: params.rows,
      hoverEffects: params.hoverEffects,
      rippleEffects: params.rippleEffects,
      activeMaskWeightCache: params.runtime.activeMaskWeightCache,
      reactiveTime: params.runtime.reactiveTime,
      getCellIndex: params.getCellIndex
    });
  }

  // packages/effects/src/influences/InfluenceManager.ts
  function applyBlendedInfluenceValue(buffer, index, blendMode, value) {
    switch (blendMode) {
      case "max":
        buffer.targetSize[index] = Math.max(buffer.targetSize[index], value);
        break;
      case "add":
        buffer.targetSize[index] += value;
        break;
      case "multiply":
        buffer.targetSize[index] = buffer.targetSize[index] === 0 ? value : buffer.targetSize[index] * value;
        break;
      case "override":
        buffer.targetSize[index] = value;
        break;
    }
  }
  var InfluenceManager = class {
    constructor(gap, columns, rows, options = {}) {
      this.gap = gap;
      this.columns = columns;
      this.rows = rows;
      this.influences = [];
      this.dirty = false;
      this.smoothingBuffer = new Float32Array(0);
      this.rowRangeScratch = new Float64Array(4);
      this.compressionStrength = options.compressionStrength ?? 2.2;
      this.enableSmoothing = options.enableSmoothing ?? false;
      this.smoothingRadius = options.smoothingRadius ?? 1;
    }
    // ----------------------------------------
    // GESTIÓN
    // ----------------------------------------
    add(influence) {
      if (!this.influences.includes(influence)) {
        this.influences.push(influence);
        this.dirty = true;
      }
    }
    remove(influence) {
      const index = this.influences.indexOf(influence);
      if (index === -1) return;
      this.influences.splice(index, 1);
      this.dirty = true;
    }
    clear() {
      this.influences = [];
      this.dirty = true;
    }
    removeDead() {
      let write = 0;
      const before = this.influences.length;
      for (let read = 0; read < before; read++) {
        const influence = this.influences[read];
        if (influence.isAlive()) {
          this.influences[write++] = influence;
        }
      }
      if (write !== before) {
        this.influences.length = write;
        this.dirty = true;
      }
    }
    update(delta) {
      for (let i = 0; i < this.influences.length; i++) {
        this.influences[i].update(delta);
      }
      this.removeDead();
    }
    // ----------------------------------------
    // APPLY
    // ----------------------------------------
    apply(buffer, getCellIndex) {
      if (this.influences.length === 0) return;
      if (this.dirty) {
        this.influences.sort((a, b) => b.priority - a.priority);
        this.dirty = false;
      }
      const maxSize = buffer.maxSize;
      let touchedAny = false;
      for (let i = 0; i < this.influences.length; i++) {
        const influence = this.influences[i];
        const bounds = influence.getBounds();
        const minCol = Math.max(0, Math.floor(bounds.minX / this.gap));
        const maxCol = Math.min(this.columns - 1, Math.floor(bounds.maxX / this.gap));
        const minRow = Math.max(0, Math.floor(bounds.minY / this.gap));
        const maxRow = Math.min(this.rows - 1, Math.floor(bounds.maxY / this.gap));
        if (influence.getRowRange) {
          if (this.applyInfluenceWithRowRange(
            influence,
            buffer,
            getCellIndex,
            maxSize,
            minCol,
            maxCol,
            minRow,
            maxRow
          )) {
            touchedAny = true;
          }
          continue;
        }
        for (let x = minCol; x <= maxCol; x++) {
          for (let y = minRow; y <= maxRow; y++) {
            const index = getCellIndex(x, y);
            const value = influence.getInfluence(
              buffer.x[index],
              buffer.y[index],
              maxSize
            );
            if (value <= 0) continue;
            touchedAny = true;
            applyBlendedInfluenceValue(buffer, index, influence.blendMode, value);
          }
        }
      }
      if (touchedAny) {
        this.compressField(buffer);
        if (this.enableSmoothing) {
          this.smoothField(buffer, getCellIndex);
        }
      }
    }
    /**
     * Row-major counterpart of apply()'s inner double loop, used only for influences that
     * implement getRowRange (e.g. RippleInfluence, whose square AABB can grow to cover the
     * whole grid while the actual ring stays thin -- see Influence.getRowRange's contract
     * doc). Row-outer / column-inner (rather than apply()'s column-outer / row-inner) is
     * required so getRowRange(y) -- which only depends on the row -- is computed once per
     * row instead of once per cell. Safe: within a single influence's own pass, the set of
     * cells visited (and the blend math applied to each) doesn't depend on visit order --
     * only cross-influence ordering (via the priority sort in apply()) matters, and that's
     * untouched here.
     */
    applyInfluenceWithRowRange(influence, buffer, getCellIndex, maxSize, minCol, maxCol, minRow, maxRow) {
      const getRowRange = influence.getRowRange.bind(influence);
      const scratch = this.rowRangeScratch;
      let touchedAny = false;
      for (let row = minRow; row <= maxRow; row++) {
        const worldY = row * this.gap;
        const count = getRowRange(worldY, scratch);
        for (let p = 0; p < count; p++) {
          const colStart = Math.max(minCol, Math.floor(scratch[p * 2] / this.gap));
          const colEnd = Math.min(maxCol, Math.floor(scratch[p * 2 + 1] / this.gap));
          for (let col = colStart; col <= colEnd; col++) {
            const index = getCellIndex(col, row);
            const value = influence.getInfluence(
              buffer.x[index],
              buffer.y[index],
              maxSize
            );
            if (value <= 0) continue;
            touchedAny = true;
            applyBlendedInfluenceValue(buffer, index, influence.blendMode, value);
          }
        }
      }
      return touchedAny;
    }
    // ----------------------------------------
    // COMPRESIÓN
    // ----------------------------------------
    compressField(buffer) {
      const k = this.compressionStrength;
      const max = buffer.maxSize;
      for (let i = 0; i < buffer.count; i++) {
        const value = buffer.targetSize[i];
        if (value <= 0) {
          buffer.targetSize[i] = 0;
          continue;
        }
        buffer.targetSize[i] = max * (1 - Math.exp(-k * value / max));
      }
    }
    // ----------------------------------------
    // SMOOTH
    // ----------------------------------------
    smoothField(buffer, getCellIndex) {
      if (this.smoothingBuffer.length !== buffer.count) {
        this.smoothingBuffer = new Float32Array(buffer.count);
      }
      const temp = this.smoothingBuffer;
      for (let x = 0; x < this.columns; x++) {
        for (let y = 0; y < this.rows; y++) {
          const index = getCellIndex(x, y);
          let sum = 0;
          let count = 0;
          for (let dx = -this.smoothingRadius; dx <= this.smoothingRadius; dx++) {
            for (let dy = -this.smoothingRadius; dy <= this.smoothingRadius; dy++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < this.columns && ny >= 0 && ny < this.rows) {
                const nIndex = getCellIndex(nx, ny);
                sum += buffer.targetSize[nIndex];
                count++;
              }
            }
          }
          temp[index] = sum / count;
        }
      }
      for (let i = 0; i < buffer.count; i++) {
        buffer.targetSize[i] = temp[i];
      }
    }
  };

  // packages/effects/src/influences/RippleInfluence.ts
  var RippleInfluence = class {
    constructor(originX, originY, speed, thickness, strength, maxRadius) {
      this.originX = originX;
      this.originY = originY;
      this.speed = speed;
      this.thickness = thickness;
      this.strength = strength;
      this.maxRadius = maxRadius;
      this.priority = 10;
      this.blendMode = "max";
      this.radius = 0;
    }
    reset(originX, originY, speed, thickness, strength, maxRadius) {
      this.originX = originX;
      this.originY = originY;
      this.speed = speed;
      this.thickness = thickness;
      this.strength = strength;
      this.maxRadius = maxRadius;
      this.radius = 0;
    }
    update(delta) {
      this.radius += this.speed * delta;
    }
    isAlive() {
      return this.radius < this.maxRadius;
    }
    getBounds() {
      return {
        minX: this.originX - this.radius - this.thickness,
        maxX: this.originX + this.radius + this.thickness,
        minY: this.originY - this.radius - this.thickness,
        maxY: this.originY + this.radius + this.thickness
      };
    }
    getInfluence(x, y, maxSize) {
      const falloff = this.getRingFactorAt(x, y);
      if (falloff <= 0) return 0;
      return falloff * maxSize * this.strength;
    }
    /**
     * Per-row narrowing hook (see Influence.getRowRange's contract). getRingFactorAt is
     * nonzero iff max(0, radius-thickness) <= sqrt(dx^2+dy^2) <= radius+thickness, so for a
     * fixed row (fixed dy) this solves to 0, 1, or 2 intervals of dx -- a safe (never
     * narrower) superset of where this row's ring factor is actually nonzero.
     */
    getRowRange(y, out) {
      const dy = y - this.originY;
      const dySq = dy * dy;
      const high = this.radius + this.thickness;
      const hiSq = high * high - dySq;
      if (hiSq < 0) return 0;
      const low = Math.max(0, this.radius - this.thickness);
      const loSqRaw = low * low - dySq;
      const hiDx = Math.sqrt(hiSq);
      if (loSqRaw <= 0) {
        out[0] = this.originX - hiDx;
        out[1] = this.originX + hiDx;
        return 1;
      }
      const loDx = Math.sqrt(loSqRaw);
      out[0] = this.originX - hiDx;
      out[1] = this.originX - loDx;
      out[2] = this.originX + loDx;
      out[3] = this.originX + hiDx;
      return 2;
    }
    getRingFactorAt(x, y) {
      const dx = x - this.originX;
      const dy = y - this.originY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const diff = Math.abs(distance - this.radius);
      if (diff > this.thickness) return 0;
      const normalized = 1 - diff / this.thickness;
      const falloff = normalized * normalized;
      return falloff;
    }
    getOriginX() {
      return this.originX;
    }
    getOriginY() {
      return this.originY;
    }
  };

  // packages/effects/src/influences/Masks/TextMaskInfluence.ts
  var TextMaskInfluence = class extends MaskInfluence {
    constructor(text, centerX, centerY, options) {
      super(centerX, centerY, options.strength ?? 1);
      this.elapsed = 0;
      this.text = text;
      this.font = options.font;
      this.blurRadius = options.blurRadius ?? 0;
      this.revealMode = options.reveal?.mode ?? "instant";
      this.charsPerSecond = Math.max(0.1, options.reveal?.charsPerSecond ?? 12);
      this.revealLoop = options.reveal?.loop ?? false;
      this.startDelayMs = Math.max(0, options.reveal?.startDelayMs ?? 0);
      this.revealedChars = this.revealMode === "typewriter" ? 0 : text.length;
      this.canvas = document.createElement("canvas");
      this.ctx = this.canvas.getContext("2d");
      this.generateMask();
    }
    update(delta) {
      if (this.revealMode !== "typewriter") return;
      this.elapsed += delta;
      const effectiveElapsed = Math.max(0, this.elapsed - this.startDelayMs);
      const totalChars = this.text.length;
      let charsRevealed = Math.floor(effectiveElapsed * 1e-3 * this.charsPerSecond);
      if (this.revealLoop && totalChars > 0) {
        const revealDurationMs = totalChars / this.charsPerSecond * 1e3;
        const holdMs = revealDurationMs * 0.3;
        const cycleMs = revealDurationMs + holdMs;
        const cyclePos = effectiveElapsed % cycleMs;
        charsRevealed = cyclePos >= revealDurationMs ? totalChars : Math.floor(cyclePos * 1e-3 * this.charsPerSecond);
      }
      charsRevealed = Math.max(0, Math.min(totalChars, charsRevealed));
      if (charsRevealed !== this.revealedChars) {
        this.revealedChars = charsRevealed;
        this.generateMask();
      }
    }
    resetReveal() {
      if (this.revealMode !== "typewriter") return;
      this.elapsed = 0;
      this.revealedChars = 0;
      this.generateMask();
    }
    onUpdate(_) {
    }
    generateMask() {
      this.ctx.font = this.font;
      const metrics = this.ctx.measureText(this.text);
      this.width = Math.max(1, Math.ceil(metrics.width));
      this.height = Math.max(1, Math.ceil(
        metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent
      ));
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      this.buffer = new Float32Array(
        this.width * this.height
      );
      if (!this.text.trim()) {
        return;
      }
      const visibleText = this.revealMode === "typewriter" ? this.text.slice(0, this.revealedChars) : this.text;
      this.ctx.font = this.font;
      this.ctx.fillStyle = "white";
      if (visibleText.length > 0) {
        this.ctx.fillText(
          visibleText,
          0,
          Math.max(1, metrics.actualBoundingBoxAscent)
        );
      }
      let imageData;
      try {
        imageData = this.ctx.getImageData(
          0,
          0,
          this.width,
          this.height
        );
      } catch {
        return;
      }
      const data = imageData.data;
      for (let i = 0; i < this.buffer.length; i++) {
        const alpha = data[i * 4 + 3] / 255;
        this.buffer[i] = alpha;
      }
      if (this.blurRadius > 0) {
        this.applyBlur();
      }
    }
    applyBlur() {
      const temp = new Float32Array(this.buffer.length);
      for (let x = 0; x < this.width; x++) {
        for (let y = 0; y < this.height; y++) {
          let sum = 0;
          let count = 0;
          for (let dx = -this.blurRadius; dx <= this.blurRadius; dx++) {
            for (let dy = -this.blurRadius; dy <= this.blurRadius; dy++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                sum += this.buffer[ny * this.width + nx];
                count++;
              }
            }
          }
          temp[y * this.width + x] = sum / count;
        }
      }
      this.buffer = temp;
    }
  };

  // packages/effects/src/influences/Masks/ImageMaskInfluence.ts
  var MAX_MASK_BUFFER_DIMENSION = 1024;
  var ImageMaskInfluence = class extends MaskInfluence {
    constructor(imageSrc, centerX, centerY, options = {}) {
      super(centerX, centerY, options.strength ?? 1);
      this.loaded = false;
      this.failed = false;
      this.scale = options.scale ?? 1;
      this.sampleMode = options.sampleMode ?? "luminance";
      this.threshold = options.threshold ?? 0.5;
      this.blurRadius = options.blurRadius ?? 0;
      this.dithering = options.dithering ?? false;
      this.gap = options.gap;
      this.onError = options.onError;
      this.canvas = document.createElement("canvas");
      this.ctx = this.canvas.getContext("2d");
      this.image = new Image();
      this.image.src = imageSrc;
      this.image.onload = () => {
        this.generateMask();
        this.loaded = true;
      };
      this.image.onerror = () => {
        this.failed = true;
        this.loaded = false;
        this.onError?.("image failed to load");
      };
    }
    onUpdate(delta) {
      void delta;
    }
    update(_) {
    }
    isAlive() {
      return !this.failed;
    }
    resolveBufferResolution() {
      if (!this.gap) {
        return { width: this.width, height: this.height };
      }
      const nativeWidth = this.image.width;
      const nativeHeight = this.image.height;
      const longest = Math.max(nativeWidth, nativeHeight);
      const ratio = longest > MAX_MASK_BUFFER_DIMENSION ? MAX_MASK_BUFFER_DIMENSION / longest : 1;
      return {
        width: Math.max(1, Math.round(nativeWidth * ratio)),
        height: Math.max(1, Math.round(nativeHeight * ratio))
      };
    }
    generateMask() {
      if (!this.image.width || !this.image.height) return;
      this.width = Math.max(1, Math.floor(this.image.width * this.scale));
      this.height = Math.max(1, Math.floor(this.image.height * this.scale));
      if (this.width <= 0 || this.height <= 0) return;
      const { width: bufferWidth, height: bufferHeight } = this.resolveBufferResolution();
      this.canvas.width = bufferWidth;
      this.canvas.height = bufferHeight;
      this.ctx.clearRect(0, 0, bufferWidth, bufferHeight);
      try {
        this.ctx.drawImage(
          this.image,
          0,
          0,
          bufferWidth,
          bufferHeight
        );
      } catch {
        this.failed = true;
        this.onError?.("drawImage failed");
        return;
      }
      let imageData;
      try {
        imageData = this.ctx.getImageData(
          0,
          0,
          bufferWidth,
          bufferHeight
        );
      } catch {
        this.failed = true;
        this.onError?.("getImageData failed");
        return;
      }
      const data = imageData.data;
      this.buffer = new Float32Array(bufferWidth * bufferHeight);
      for (let i = 0; i < this.buffer.length; i++) {
        const index = i * 4;
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        const a = data[index + 3] / 255;
        let value = 0;
        switch (this.sampleMode) {
          case "alpha":
            value = a;
            break;
          case "luminance":
            value = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            break;
          case "threshold": {
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            value = lum > this.threshold ? 1 : 0;
            break;
          }
          case "invert":
            value = 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            break;
        }
        if (this.dithering) {
          value += (Math.random() - 0.5) * 0.05;
        }
        this.buffer[i] = Math.max(0, Math.min(1, value));
      }
      this.bufferWidth = bufferWidth;
      this.bufferHeight = bufferHeight;
      if (this.gap) {
        this.sampleBlockX = Math.min(8, Math.max(1, Math.round(this.gap * bufferWidth / this.width)));
        this.sampleBlockY = Math.min(8, Math.max(1, Math.round(this.gap * bufferHeight / this.height)));
      }
      if (this.blurRadius > 0) {
        this.applyBlur();
      }
    }
    applyBlur() {
      const width = this.bufferWidth;
      const height = this.bufferHeight;
      const temp = new Float32Array(this.buffer.length);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sum = 0;
          let count = 0;
          for (let dy = -this.blurRadius; dy <= this.blurRadius; dy++) {
            for (let dx = -this.blurRadius; dx <= this.blurRadius; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                sum += this.buffer[ny * width + nx];
                count++;
              }
            }
          }
          temp[y * width + x] = sum / count;
        }
      }
      this.buffer = temp;
    }
  };

  // packages/effects/src/entities/pixel-grid/internal/runtime-controller.ts
  function createPixelGridRuntimeController(params) {
    const centerX = params.width * 0.5;
    const centerY = params.height * 0.5;
    const gridDimensions = resolveGuardedGridDimensions(
      params.width,
      params.height,
      params.config.gap,
      params.resolvedConfig.performance.maxCellsCap
    );
    const effectiveGap = gridDimensions.gap;
    const columns = gridDimensions.columns;
    const rows = gridDimensions.rows;
    const inverseGap = 1 / effectiveGap;
    const cacheSize = columns * rows;
    const runtime = createPixelGridRuntimeState(cacheSize);
    const getCellIndex = (x, y) => x * rows + y;
    const buffer = createCellBuffer(columns, rows, effectiveGap, params.config.colors);
    const influenceManager = new InfluenceManager(
      effectiveGap,
      columns,
      rows,
      DEFAULT_PIXEL_GRID_RUNTIME_TUNING
    );
    const imageMasks = params.resolvedConfig.imageMasks.map((mask) => ({
      id: mask.id,
      type: "image",
      influence: new ImageMaskInfluence(
        mask.src,
        mask.centerX ?? centerX,
        mask.centerY ?? centerY,
        {
          scale: mask.scale ?? 3,
          sampleMode: mask.sampleMode ?? "invert",
          strength: mask.strength ?? 1.5,
          threshold: mask.threshold,
          blurRadius: mask.blurRadius,
          dithering: mask.dithering,
          gap: mask.gap ?? effectiveGap,
          onError: (reason) => params.onMaskError?.({ maskId: mask.id, src: mask.src, reason })
        }
      )
    }));
    const textMasks = params.resolvedConfig.textMasks.map((mask) => ({
      id: mask.id,
      type: "text",
      influence: new TextMaskInfluence(
        mask.text,
        mask.centerX ?? centerX,
        mask.centerY ?? centerY,
        {
          font: mask.font ?? "bold 160px Arial",
          strength: mask.strength ?? 0.9,
          blurRadius: mask.blurRadius ?? 2,
          reveal: mask.reveal
        }
      )
    }));
    const maskState = createMaskStateMachine({
      influenceManager,
      maskTimeline: params.resolvedConfig.maskTimeline,
      initialMask: params.resolvedConfig.initialMask,
      imageMasks,
      textMasks
    });
    const maskWeightCache = createMaskWeightCacheCoordinator({
      buffer,
      runtime,
      maskState,
      hoverEffects: params.resolvedConfig.hoverEffects,
      rippleEffects: params.resolvedConfig.rippleEffects,
      breathing: params.resolvedConfig.breathing,
      influenceOptions: params.influenceOptions
    });
    const renderViewport = {
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0
    };
    const effectsPipeline = createPixelGridEffectsPipeline({
      buffer,
      pointer: params.engine.mouse,
      effects: params.resolvedConfig.effects
    });
    setupBaseInfluences({
      engine: params.engine,
      width: params.width,
      height: params.height,
      config: params.config,
      options: params.influenceOptions,
      hoverEffects: params.resolvedConfig.hoverEffects,
      organicNoise: params.resolvedConfig.organicNoise,
      organicNoiseLayers: params.resolvedConfig.organicNoiseLayers,
      influenceManager
    });
    const maxRipples = Math.min(
      params.resolvedConfig.rippleEffects.maxRipples,
      params.resolvedConfig.performance.maxRipplesCap
    );
    const acquireRipple = (x, y, speed, thickness, strength, maxRadius) => {
      const recycled = runtime.recycledRipples.pop();
      if (recycled) {
        recycled.reset(
          x,
          y,
          speed,
          thickness,
          strength,
          maxRadius
        );
        return recycled;
      }
      return new RippleInfluence(
        x,
        y,
        speed,
        thickness,
        strength,
        maxRadius
      );
    };
    const recycleRipple = (ripple) => {
      runtime.recycledRipples.push(ripple);
    };
    const prepareMaskWeightRecompute = () => maskWeightCache.prepareRecompute();
    const writeCellMaskWeights = (targetBuffer, index) => maskWeightCache.writeCellMaskWeights(targetBuffer, index);
    const applyHoverBreathingAndRipple = () => {
      if (runtime.activeRipples.length === 0) {
        applyHoverAndBreathingPass({
          buffer,
          runtime,
          hoverEffects: params.resolvedConfig.hoverEffects,
          hoverEnabled: !!params.influenceOptions.hover,
          breathing: params.resolvedConfig.breathing,
          mouse: params.engine.mouse
        });
        return;
      }
      applyHoverInteractionsPass({
        buffer,
        runtime,
        hoverEffects: params.resolvedConfig.hoverEffects,
        hoverEnabled: !!params.influenceOptions.hover,
        mouse: params.engine.mouse
      });
      applyReactiveRipplePass({
        buffer,
        runtime,
        rippleEnabled: !!params.influenceOptions.ripple,
        gap: effectiveGap,
        inverseGap,
        columns,
        rows,
        hoverEffects: params.resolvedConfig.hoverEffects,
        rippleEffects: params.resolvedConfig.rippleEffects,
        getCellIndex
      });
      applyBreathingSystem({
        buffer,
        breathing: params.resolvedConfig.breathing,
        mouse: params.engine.mouse,
        imageMaskWeightCache: runtime.imageMaskWeightCache,
        textMaskWeightCache: runtime.textMaskWeightCache,
        reactiveTime: runtime.reactiveTime
      });
    };
    const applyPostEffects = () => {
      effectsPipeline.update(pipelineParams.delta);
      effectsPipeline.apply(buffer);
    };
    const pipelineParams = {
      delta: 0,
      buffer,
      expandEase: params.config.expandEase,
      runtime,
      influenceManager,
      maskState,
      getCellIndex,
      prepareMaskWeightRecompute,
      writeCellMaskWeights,
      applyHoverBreathingAndRipple,
      applyPostEffects
    };
    return {
      update(delta) {
        pipelineParams.delta = delta;
        runPixelGridUpdatePipeline(pipelineParams);
      },
      render(renderer, alpha) {
        if (params.resolvedConfig.performance.viewportCulling) {
          const size = params.engine.getSize?.();
          if (size) {
            const padding = params.resolvedConfig.performance.cullingPadding;
            renderViewport.minX = -padding;
            renderViewport.minY = -padding;
            renderViewport.maxX = size.width + padding;
            renderViewport.maxY = size.height + padding;
            renderPixelCells(
              renderer,
              buffer,
              params.resolvedConfig.performance.minRenderableSize,
              renderViewport,
              alpha
            );
            return;
          }
        }
        renderPixelCells(
          renderer,
          buffer,
          params.resolvedConfig.performance.minRenderableSize,
          void 0,
          alpha
        );
      },
      triggerRipple(x, y) {
        if (!params.influenceOptions.ripple) return;
        const maxRadius = params.resolvedConfig.rippleEffects.maxRadius ?? Math.max(params.width, params.height) * 1.2;
        if (runtime.activeRipples.length >= maxRipples) {
          const oldest = runtime.activeRipples[0];
          if (oldest) {
            const lastIndex = runtime.activeRipples.length - 1;
            runtime.activeRipples[0] = runtime.activeRipples[lastIndex];
            runtime.activeRipples.length = lastIndex;
            influenceManager.remove(oldest);
            recycleRipple(oldest);
          }
        }
        const ripple = acquireRipple(
          x,
          y,
          params.resolvedConfig.rippleEffects.speed,
          params.resolvedConfig.rippleEffects.thickness,
          params.resolvedConfig.rippleEffects.strength,
          maxRadius
        );
        runtime.activeRipples.push(ripple);
        influenceManager.add(ripple);
      },
      destroy() {
        runtime.activeRipples.length = 0;
        runtime.recycledRipples.length = 0;
        effectsPipeline.dispose();
      },
      getCellBufferForDebug() {
        return buffer;
      },
      getDebugSnapshot() {
        let activeCells = 0;
        for (let index = 0; index < buffer.count; index++) {
          if (buffer.targetSize[index] > 0.01) activeCells++;
        }
        return {
          totalCells: buffer.count,
          activeCells,
          activeRipples: runtime.activeRipples.length,
          timeline: {
            playing: maskState.isPlaying(),
            stepIndex: maskState.getCurrentStepIndex()
          }
        };
      },
      playMaskTimeline() {
        maskState.play();
      },
      pauseMaskTimeline() {
        maskState.pause();
      },
      resetMaskTimeline() {
        maskState.reset();
      },
      getMaskTimelineState() {
        return {
          playing: maskState.isPlaying(),
          stepIndex: maskState.getCurrentStepIndex()
        };
      },
      getWarnings() {
        return gridDimensions.warnings;
      }
    };
  }

  // packages/effects/src/utils/reduced-motion.ts
  function prefersReducedMotion() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  // packages/effects/src/entities/PixelGridEffect.ts
  var PixelGridEffect = class extends Entity {
    constructor(engine, width, height, config, influenceOptions = {
      ripple: true,
      hover: true,
      organic: false
    }, events = {}) {
      super();
      this.engine = engine;
      this.config = config;
      this.events = events;
      this.influenceOptions = { ...influenceOptions };
      this.resolvedConfig = resolvePixelGridConfig(config);
      this.emitConfigWarnings(this.resolvedConfig.warnings);
      this.reducedMotionActive = this.resolvedConfig.respectReducedMotion && prefersReducedMotion();
      if (this.reducedMotionActive) {
        this.resolvedConfig.breathing.enabled = false;
        this.resolvedConfig.hoverEffects.magnetic.enabled = false;
        this.resolvedConfig.hoverEffects.jitter = 0;
      }
      this.sanitizedConfig = {
        ...this.config,
        colors: this.resolvedConfig.colors,
        gap: this.resolvedConfig.gap,
        expandEase: this.resolvedConfig.expandEase,
        breathSpeed: this.resolvedConfig.breathSpeed
      };
      this.applyCanvasBackgroundFromConfig();
      this.width = Math.max(1, Math.round(width));
      this.height = Math.max(1, Math.round(height));
      this.runtime = createPixelGridRuntimeController({
        engine: this.engine,
        width: this.width,
        height: this.height,
        config: this.sanitizedConfig,
        influenceOptions: this.influenceOptions,
        resolvedConfig: this.resolvedConfig,
        onMaskError: this.events.onMaskError
      });
      this.emitConfigWarnings(this.runtime.getWarnings());
      this.cellBuffer = this.runtime.getCellBufferForDebug();
    }
    applyCanvasBackgroundFromConfig() {
      if (this.config.canvasBackground === void 0) return;
      this.engine.setClearColor?.(this.config.canvasBackground);
    }
    emitConfigWarnings(warnings) {
      if (warnings.length === 0) return;
      if (typeof console === "undefined" || typeof console.warn !== "function") return;
      for (const warning of warnings) {
        console.warn(`[PixelGridEffect] ${warning}`);
      }
    }
    update(delta) {
      this.runtime.update(delta);
    }
    render(renderer, alpha = 1) {
      this.runtime.render(renderer, alpha);
    }
    triggerRipple(x, y) {
      if (this.reducedMotionActive) return;
      this.runtime.triggerRipple(x, y);
    }
    isReducedMotionActive() {
      return this.reducedMotionActive;
    }
    resize(width, height) {
      const nextWidth = Math.max(1, Math.round(width));
      const nextHeight = Math.max(1, Math.round(height));
      if (nextWidth === this.width && nextHeight === this.height) return;
      this.runtime?.destroy();
      this.width = nextWidth;
      this.height = nextHeight;
      this.runtime = createPixelGridRuntimeController({
        engine: this.engine,
        width: this.width,
        height: this.height,
        config: this.sanitizedConfig,
        influenceOptions: this.influenceOptions,
        resolvedConfig: this.resolvedConfig,
        onMaskError: this.events.onMaskError
      });
      this.emitConfigWarnings(this.runtime.getWarnings());
      this.cellBuffer = this.runtime.getCellBufferForDebug();
    }
    onDestroy() {
      this.runtime.destroy();
    }
    setCanvasBackground(background) {
      this.engine.setClearColor?.(background);
    }
    playMaskTimeline() {
      this.runtime.playMaskTimeline();
    }
    pauseMaskTimeline() {
      this.runtime.pauseMaskTimeline();
    }
    resetMaskTimeline() {
      this.runtime.resetMaskTimeline();
    }
    getMaskTimelineState() {
      return this.runtime.getMaskTimelineState();
    }
    getDebugSnapshot() {
      return this.runtime.getDebugSnapshot();
    }
  };
  return __toCommonJS(tmp_entry_exports);
})();
