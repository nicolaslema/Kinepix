import type { Engine, Values } from "./schema";

export interface Scene {
  id: string;
  name: string;
  engine: Engine;
  about: string;
  values: Values;
}

const step = (type: "text" | "image" | "both", text: string, image: string, mode: "morph" | "fade" | "dissolve" | "travel", blend: "max" | "multiply" | "add" = "max") =>
  ({ type, text, image, blend, holdMs: 1600, mode, durationMs: 1100 });

/** Starting points. Between them they turn on every effect, so they also work as a visual check. */
export const scenes: Scene[] = [
  { id: "titulo", name: "Título vivo", engine: "grid", about: "Texto que se abre al paso del puntero.", values: {
    "grid.colors": ["#5fe0e0", "#2f97b5", "#ff9452", "#ffe0a3"], "grid.canvasBackground": "#15183f", "grid.gap": 8,
    "mask.kind": "text",
    "grid.hoverEffects.mode": "reactive", "grid.hoverEffects.interactionScope": "all", "grid.hoverEffects.displace": 16, "grid.hoverEffects.radius": 130,
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.strength": 0.3, "grid.organicNoise.speed": 0.001 } },
  { id: "lluvia", name: "Lluvia", engine: "grid", about: "Ondas con tinte. Hacé clic varias veces.", values: {
    "grid.colors": ["#164e63", "#0e7490", "#155e75"], "grid.canvasBackground": "#04141a", "grid.gap": 9,
    "grid.rippleEffects.tintPalette": ["#a5f3fc", "#f0fdfa", "#22d3ee"], "grid.rippleEffects.speed": 0.35, "grid.rippleEffects.thickness": 70, "grid.rippleEffects.displaceMultiplier": 3,
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.pattern": "perlin", "grid.organicNoise.strength": 0.45 } },
  { id: "esfera", name: "Esfera que respira", engine: "grid", about: "Máscara de imagen con respiración.", values: {
    "grid.colors": ["#f472b6", "#c084fc", "#818cf8"], "grid.canvasBackground": "#1a0b2e", "grid.gap": 9,
    "mask.kind": "image", "grid.breathing.enabled": true, "grid.breathing.speed": 2.4, "grid.breathing.radius": 420, "grid.breathing.radiusY": 420,
    "grid.hoverEffects.mode": "reactive", "grid.hoverEffects.displace": 10 } },
  { id: "secuencia", name: "Secuencia", engine: "grid", about: "Texto e imagen con las tres transiciones y un paso combinado.", values: {
    "grid.colors": ["#fde68a", "#fb923c", "#ef4444"], "grid.canvasBackground": "#2a0f12", "grid.gap": 8, "mask.kind": "sequence",
    "mask.text.strength": 1.5,
    "mask.sequence.steps": [step("text", "UNO", "", "morph"), step("image", "", "sphere", "dissolve"), step("text", "DOS", "", "fade"), step("both", "AMBOS", "stripes", "morph", "multiply")] } },
  { id: "mudanza", name: "Mudanza", engine: "grid", about: "Los mismos píxeles viajan de una forma a la siguiente.", values: {
    "grid.colors": ["#5fe0e0", "#ffe0a3", "#ff9452", "#8b7cf6"], "grid.canvasBackground": "#12142e", "grid.gap": 8, "mask.kind": "sequence", "mask.image.sampleMode": "alpha",
    "mask.sequence.steps": [
      { ...step("text", "VIAJA", "", "travel"), durationMs: 1800 }, { ...step("image", "", "rocket", "travel"), durationMs: 1800 },
      { ...step("text", "LEJOS", "", "travel"), durationMs: 1800 }, { ...step("image", "", "sphere", "travel"), durationMs: 1800 }],
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.strength": 0.12, "grid.organicNoise.speed": 0.001,
    "grid.hoverEffects.mode": "reactive", "grid.hoverEffects.displace": 14 } },
  { id: "relieve", name: "Relieve", engine: "grid", about: "La grilla con volumen, inclinada hacia el puntero.", values: {
    "grid.colors": ["#f0abfc", "#a78bfa", "#38bdf8", "#1e3a8a"], "grid.canvasBackground": "#0a0a1f", "grid.gap": 9,
    "grid.depth.enabled": true, "grid.depth.tilt": 22, "grid.depth.relief": 70, "grid.depth.perspective": 0.9, "grid.depth.sway": 8, "grid.depth.shade": 0.7,
    "mask.kind": "sequence", "mask.sequence.steps": [{ ...step("text", "RELIEVE", "", "travel"), durationMs: 2000 }, { ...step("image", "", "sphere", "travel"), durationMs: 2000 }],
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.strength": 0.45, "grid.organicNoise.speed": 0.001 } },
  { id: "marea", name: "Marea", engine: "grid", about: "Dos capas de ruido, oleaje y color por celda.", values: {
    "grid.colors": ["#0ea5e9", "#22d3ee", "#a7f3d0", "#6366f1"], "grid.canvasBackground": "#071a2f", "grid.gap": 11,
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.strength": 0.8,
    "layer.enabled": true, "layer.falloff": "none", "layer.pattern": "turbulence", "layer.speed": 0.0005,
    "grid.effects.waveWobble.enabled": true, "grid.effects.waveWobble.amplitude": 14, "grid.effects.chromaticBreathing.enabled": true, "grid.effects.chromaticBreathing.speed": 2 } },
  { id: "iman", name: "Imán y estela", engine: "grid", about: "Las celdas siguen al puntero y su recorrido.", values: {
    "grid.colors": ["#fafaf9", "#d6d3d1", "#fb7185"], "grid.canvasBackground": "#1c1917", "grid.gap": 14,
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.strength": 0.7, "grid.organicNoise.pattern": "cells",
    "grid.hoverEffects.magnetic.enabled": true, "grid.hoverEffects.magnetic.strength": 4, "grid.hoverEffects.magnetic.radius": 220,
    "grid.effects.magneticTrail.enabled": true, "grid.effects.magneticTrail.strength": 9, "grid.effects.magneticTrail.lifetimeMs": 1200 } },
  { id: "interferencia", name: "Interferencia", engine: "grid", about: "Presioná para sacudir y lanzar una onda expansiva.", values: {
    "grid.colors": ["#ff2e63", "#08d9d6", "#eaeaea"], "grid.canvasBackground": "#252a34", "grid.gap": 9,
    "mask.kind": "text", "mask.text.text": "ERROR", "mask.text.fontFamily": "Courier New", "mask.text.strength": 2,
    "grid.effects.glitchRgbSplit.enabled": true, "grid.effects.glitchRgbSplit.radius": 220, "grid.effects.glitchRgbSplit.jitterAmount": 26, "grid.effects.glitchRgbSplit.durationMs": 500,
    "grid.effects.shockwaveBurst.enabled": true, "grid.effects.shockwaveBurst.strength": 1.2, "grid.effects.shockwaveBurst.scope": "all",
    "grid.effects.dissolve.enabled": true, "grid.effects.dissolve.amount": 0.12, "grid.effects.dissolve.speed": 0.1 } },
  { id: "linterna", name: "Linterna", engine: "grid", about: "Solo se ve lo que está cerca del puntero.", values: {
    "grid.colors": ["#fef08a", "#facc15", "#a16207"], "grid.canvasBackground": "#0c0a09", "grid.gap": 9,
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.pattern": "turbulence", "grid.organicNoise.strength": 1.2,
    "grid.effects.cursorSpotlight.enabled": true, "grid.effects.cursorSpotlight.minOpacity": 0.06, "grid.effects.constellationConnect.enabled": true, "influence.hover": false } },
  { id: "derrumbe", name: "Derrumbe", engine: "grid", about: "Las letras caen cuando cambia el texto.", values: {
    "grid.colors": ["#a3e635", "#4d7c0f", "#ecfccb"], "grid.canvasBackground": "#14210a", "grid.gap": 9, "mask.kind": "sequence",
    "mask.sequence.steps": [{ ...step("text", "CAE", "", "fade"), durationMs: 60 }, { ...step("text", "SUBE", "", "fade"), durationMs: 60 }],
    "grid.effects.gravityFallApart.enabled": true, "grid.effects.gravityFallApart.gravity": 0.002, "grid.effects.gravityFallApart.fallDurationMs": 1100, "grid.effects.gravityFallApart.activationThreshold": 0.5 } },
  { id: "barrido", name: "Barrido de luz", engine: "grid", about: "Una franja enciende la grilla mientras rota la paleta.", values: {
    "grid.colors": ["#6d28d9", "#db2777", "#f59e0b", "#14b8a6"], "grid.canvasBackground": "#110726", "grid.gap": 12,
    "grid.effects.scanLineReveal.enabled": true, "grid.effects.scanLineReveal.speed": 320, "grid.effects.scanLineReveal.bandWidth": 220,
    "grid.effects.paletteCycle.enabled": true, "grid.effects.paletteCycle.speed": 0.3 } },
  { id: "tarjeta", name: "Tarjeta", engine: "grid", about: "Contenido encima que no corta la interacción.", values: {
    "stage.frame": "card", "react.preset": "card-soft", "grid.colors": ["#0f766e", "#14b8a6", "#5eead4"], "grid.canvasBackground": "#062a28", "grid.gap": 8,
    "grid.hoverEffects.interactionScope": "all", "grid.hoverEffects.displace": 8, "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.strength": 0.5 } },
  { id: "pagina", name: "Página con scroll", engine: "grid", about: "Bajá: hay ondas con el scroll y una entrada en pantalla.", values: {
    "stage.frame": "page", "react.scrollRipples.enabled": true, "react.scrollRipples.intensity": 2, "react.appear.enabled": true, "react.appear.style": "lift", "react.appear.distance": 80,
    "grid.colors": ["#1d4ed8", "#60a5fa", "#dbeafe"], "grid.canvasBackground": "#0a1433", "grid.gap": 10, "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.strength": 0.6 } },
  { id: "densa", name: "Grilla densa", engine: "grid", about: "Muchas celdas, para medir el costo.", values: {
    "grid.colors": ["#e11d48", "#fb7185", "#fecdd3"], "grid.canvasBackground": "#1f0610", "grid.gap": 4,
    "grid.organicNoise.enabled": true, "grid.organicNoise.falloff": "none", "grid.organicNoise.pattern": "perlin", "grid.organicNoise.strength": 1 } },

  { id: "viaje", name: "Viaje completo", engine: "field", about: "Las cuatro formas del prototipo, con el tiempo.", values: { "field.background": "#15183f" } },
  { id: "palabras", name: "Palabras", engine: "field", about: "Textos de distinto largo y con varias líneas.", values: {
    "field.background": "#1b1030", "shapes.list": [{ kind: "text", text: "UNO" }, { kind: "text", text: "DOS / LÍNEAS" }, { kind: "text", text: "UN TEXTO LARGO" }],
    "shapes.palette": ["#fff7ed", "#f9a8d4", "#c026d3", "#fbbf24", "#b45309"], "shapes.textDepth": 0.12, "journey.seconds": 3 } },
  { id: "solidos", name: "Sólidos", engine: "field", about: "Volúmenes definidos por una función.", values: {
    "field.background": "#0b2027", "shapes.list": [{ kind: "sphere" }, { kind: "torus" }, { kind: "machine" }], "shapes.palette": ["#f6f1d1", "#70a9a1", "#40798c", "#f4a259", "#bc4b51"] } },
  { id: "imagen", name: "Imagen", engine: "field", about: "Un dibujo que conserva sus colores y se vuelve texto.", values: {
    "field.background": "#10131f", "shapes.list": [{ kind: "image", image: "rocket" }, { kind: "text", text: "DESPEGUE" }, { kind: "image", image: "gradient", motion: "waves" }] } },
  { id: "horizonte", name: "Horizonte", engine: "field", about: "Superficies: mar, terreno y galaxia.", values: {
    "field.background": "#0d1b2a", "shapes.list": [{ kind: "waves" }, { kind: "terrain" }, { kind: "galaxy" }], "shapes.palette": ["#fefae0", "#84a98c", "#52796f", "#e9c46a", "#2f3e46"] } },
  { id: "scroll", name: "Con el scroll", engine: "field", about: "El avance sigue el scroll en los dos sentidos.", values: { "field.background": "#15183f", "journey.mode": "scroll" } },
  { id: "doscientos", name: "200 mil píxeles", engine: "field", about: "Para medir la placa de video.", values: {
    "field.background": "#15183f", "field.count": 200000, "field.adaptive": false, "shapes.list": [{ kind: "landscape" }, { kind: "galaxy" }, { kind: "torus" }] } }
];

export const scenesFor = (engine: Engine): Scene[] => scenes.filter((scene) => scene.engine === engine);
