import { palette, range, select, toggle, type Group, type Option } from "./schema";

const SCOPES = [["activeOnly", "Celdas activas"], ["all", "Todas"]] as const;
const TRIGGERS = [["pointerDown", "Al presionar"], ["hoverEnter", "Al entrar"], ["both", "Ambos"]] as const;
const POSITIONS = [["top-left", "Arriba izquierda"], ["top-right", "Arriba derecha"], ["bottom-left", "Abajo izquierda"], ["bottom-right", "Abajo derecha"]] as const;

const threshold = (path: string): Option =>
  range(`${path}.activationThreshold`, "Umbral de activación", 0.025, 0, 2, 0.025, { hint: "Tamaño desde el que una celda cuenta como activa." });

/** A post-effect: they all start disabled, and most share scope and threshold. */
function effect(name: string, title: string, hint: string, options: Option[], shared: "scoped" | "threshold" | "none" = "scoped"): Group {
  const path = `grid.effects.${name}`;
  return {
    id: name,
    title,
    hint,
    tab: "Efectos",
    toggle: toggle(`${path}.enabled`, title, false),
    options: [
      ...options.map((option) => ({ ...option, path: `${path}.${option.path}` })),
      ...(shared === "scoped" ? [select(`${path}.scope`, "Alcance", "activeOnly", SCOPES)] : []),
      ...(shared === "none" ? [] : [threshold(path)])
    ]
  };
}

const DEFAULT_SEED = 0x9e3779b9;

const noise = (path: string): Option[] => [
  select(`${path}.pattern`, "Patrón", "waves", [["waves", "Ondas"], ["perlin", "Perlin"], ["cells", "Células"], ["turbulence", "Turbulencia"]]),
  select(`${path}.falloff`, "Borde", "radial", [["radial", "Se desvanece"], ["none", "Todo el lienzo"]]),
  select(`${path}.position`, "Centro", "center", [["center", "Fijo"], ["follow-mouse", "Sigue al puntero"]]),
  range(`${path}.radius`, "Radio", 150, 20, 900, 10, { unit: "px" }),
  range(`${path}.strength`, "Fuerza", 0.4, 0, 2, 0.05),
  range(`${path}.speed`, "Velocidad", 0.002, 0, 0.01, 0.0005),
  range(`${path}.scale`, "Grano", 1, 0.2, 5, 0.1),
  range(`${path}.seed`, "Semilla", DEFAULT_SEED, 1, DEFAULT_SEED, 1)
];

const reactive = { when: (get: (path: string) => unknown) => get("grid.hoverEffects.mode") === "reactive" };
const hasMask = (...kinds: string[]) => ({ when: (get: (path: string) => unknown) => kinds.includes(String(get("mask.kind"))) });
const inReact = { when: (get: (path: string) => unknown) => get("stage.api") === "react" };
const inPage = { when: (get: (path: string) => unknown) => get("stage.api") === "react" && get("stage.frame") === "page" };

export const gridGroups: Group[] = [
  {
    id: "grid", title: "Grilla", tab: "Base",
    options: [
      palette("grid.colors", "Colores", ["#334155", "#475569", "#64748b"]),
      { type: "color", path: "grid.canvasBackground", label: "Fondo", default: "#000000" },
      range("grid.gap", "Separación", 7, 3, 40, 1, { unit: "px", hint: "Menos separación significa más celdas y más costo." }),
      range("grid.expandEase", "Rapidez de crecimiento", 0.08, 0.01, 1, 0.01),
      range("grid.breathSpeed", "Ritmo base", 1, 0.1, 5, 0.1),
      select("react.preset", "Preset de la librería", "minimal", [["minimal", "minimal"], ["card-soft", "card-soft"], ["card-ripple", "card-ripple"], ["hero-image", "hero-image"]])
    ]
  },
  {
    id: "stage", title: "Entorno", tab: "Base",
    options: [
      select("stage.frame", "Dónde se ve", "full", [["full", "Lienzo completo"], ["card", "Tarjeta con contenido"], ["page", "Página con scroll"]]),
      select("stage.api", "Se monta con", "react", [["react", "React"], ["vanilla", "Sin React"]], { hint: "Sin React usa Engine y PixelGridEffect directamente, sin scroll, entrada en pantalla ni panel." }),
      select("stage.drawer", "Dibujo", "auto", [["auto", "Automático"], ["canvas2d", "Canvas 2D"]], { hint: "Automático usa WebGL2 si hay placa de video y la grilla es grande. Se ve igual, solo cambia el costo." })
    ]
  },
  {
    id: "mask", title: "Máscara", tab: "Contenido",
    options: [
      select("mask.kind", "Tipo", "none", [["none", "Ninguna"], ["text", "Texto"], ["image", "Imagen"], ["sequence", "Secuencia"]]),
      toggle("mask.fit", "Ajustar al lienzo", true, { hint: "El texto y la imagen toman el mayor tamaño que entra.", ...hasMask("text", "image", "sequence") }),
      range("mask.share", "Parte que ocupa", 0.8, 0.2, 1, 0.05, { when: (get) => Boolean(get("mask.fit")) && get("mask.kind") !== "none" }),
      { type: "text", path: "mask.text.text", label: "Texto", default: "KINEPIX", ...hasMask("text") },
      select("mask.text.fontFamily", "Tipografía", "Arial", [["Arial", "Arial"], ["Georgia", "Georgia"], ["Impact", "Impact"], ["Courier New", "Courier New"], ["Pixelify Sans", "Pixelify Sans"]], hasMask("text", "sequence")),
      range("mask.text.fontSize", "Tamaño", 160, 40, 480, 10, { unit: "px", when: (get) => !get("mask.fit") && ["text", "sequence"].includes(String(get("mask.kind"))) }),
      select("mask.text.fontWeight", "Peso", "900", [["normal", "Normal"], ["bold", "Negrita"], ["900", "Extra negrita"]], hasMask("text", "sequence")),
      range("mask.text.strength", "Fuerza del texto", 1.6, 0, 3, 0.1, hasMask("text", "sequence")),
      range("mask.text.blurRadius", "Desenfoque del texto", 1, 0, 20, 1, { unit: "px", ...hasMask("text", "sequence") }),
      select("mask.text.reveal.mode", "Aparición", "instant", [["instant", "De una vez"], ["typewriter", "Letra por letra"]], hasMask("text", "sequence")),
      range("mask.text.reveal.charsPerSecond", "Letras por segundo", 12, 1, 40, 1, { when: (get) => get("mask.text.reveal.mode") === "typewriter" && get("mask.kind") !== "none" }),
      toggle("mask.text.reveal.loop", "Repetir aparición", false, { when: (get) => get("mask.text.reveal.mode") === "typewriter" && get("mask.kind") !== "none" }),
      { type: "image", path: "mask.image.src", label: "Imagen", default: "sphere", ...hasMask("image") },
      range("mask.image.scale", "Escala", 3, 0.5, 6, 0.1, { when: (get) => !get("mask.fit") && ["image", "sequence"].includes(String(get("mask.kind"))) }),
      select("mask.image.sampleMode", "Lectura", "invert", [["invert", "Invertida"], ["luminance", "Luminosidad"], ["alpha", "Transparencia"], ["threshold", "Umbral"]], hasMask("image", "sequence")),
      range("mask.image.threshold", "Umbral", 0.5, 0, 1, 0.05, { when: (get) => get("mask.image.sampleMode") === "threshold" && ["image", "sequence"].includes(String(get("mask.kind"))) }),
      range("mask.image.strength", "Fuerza de la imagen", 1.5, 0, 3, 0.1, hasMask("image", "sequence")),
      range("mask.image.blurRadius", "Desenfoque de la imagen", 0, 0, 20, 1, { unit: "px", ...hasMask("image", "sequence") }),
      toggle("mask.image.dithering", "Tramado", false, hasMask("image", "sequence"))
    ]
  },
  {
    id: "sequence", title: "Secuencia", tab: "Contenido", hint: "Se usa cuando la máscara es de tipo Secuencia.",
    options: [
      {
        type: "sequence", path: "mask.sequence.steps", label: "Pasos", ...hasMask("sequence"),
        default: [
          { type: "text", text: "HOLA", image: "sphere", blend: "max", holdMs: 1500, mode: "morph", durationMs: 1200 },
          { type: "image", text: "", image: "sphere", blend: "max", holdMs: 1500, mode: "dissolve", durationMs: 1200 }
        ]
      },
      toggle("mask.sequence.autoplay", "Empezar sola", true, hasMask("sequence")),
      toggle("mask.sequence.loop", "Repetir", true, hasMask("sequence"))
    ]
  },
  {
    id: "hover", title: "Puntero", tab: "Interacción", toggle: toggle("influence.hover", "Puntero", true),
    options: [
      select("grid.hoverEffects.mode", "Modo", "classic", [["classic", "Clásico"], ["reactive", "Reactivo"]]),
      range("grid.hoverEffects.radius", "Radio", 120, 10, 500, 5, { unit: "px" }),
      range("grid.hoverEffects.strength", "Fuerza", 1, 0, 3, 0.05),
      select("grid.hoverEffects.interactionScope", "Alcance", "imageMask", [["imageMask", "Dentro de la máscara"], ["activeOnly", "Celdas activas"], ["all", "Todas"]], reactive),
      range("grid.hoverEffects.deactivate", "Apagado", 0.8, 0, 1, 0.05, reactive),
      range("grid.hoverEffects.displace", "Empuje", 3, 0, 60, 0.5, { unit: "px", ...reactive }),
      range("grid.hoverEffects.jitter", "Temblor", 1.25, 0, 20, 0.25, { unit: "px", ...reactive }),
      palette("grid.hoverEffects.tintPalette", "Tinte", [], reactive)
    ]
  },
  {
    id: "magnetic", title: "Imán", tab: "Interacción", toggle: toggle("grid.hoverEffects.magnetic.enabled", "Imán", false),
    options: [
      select("grid.hoverEffects.magnetic.mode", "Sentido", "attract", [["attract", "Atrae"], ["repel", "Repele"]]),
      range("grid.hoverEffects.magnetic.strength", "Fuerza", 2.5, 0, 8, 0.1),
      range("grid.hoverEffects.magnetic.radius", "Radio", 120, 10, 500, 5, { unit: "px" })
    ]
  },
  {
    id: "ripple", title: "Ondas al hacer clic", tab: "Interacción", toggle: toggle("influence.ripple", "Ondas al hacer clic", true),
    options: [
      range("grid.rippleEffects.speed", "Velocidad", 0.5, 0.05, 2, 0.05),
      range("grid.rippleEffects.thickness", "Grosor", 50, 5, 200, 5, { unit: "px" }),
      range("grid.rippleEffects.strength", "Fuerza", 30, 0, 100, 1),
      range("grid.rippleEffects.maxRadius", "Radio máximo", 0, 0, 1500, 25, { unit: "px", hint: "0 usa el tamaño del lienzo." }),
      range("grid.rippleEffects.maxRipples", "Ondas a la vez", 20, 1, 60, 1),
      toggle("grid.rippleEffects.enabled", "Mueve las celdas", true),
      range("grid.rippleEffects.deactivateMultiplier", "Apagado", 1, 0, 4, 0.1),
      range("grid.rippleEffects.displaceMultiplier", "Empuje", 1, 0, 6, 0.1),
      range("grid.rippleEffects.jitterMultiplier", "Temblor", 1, 0, 6, 0.1),
      palette("grid.rippleEffects.tintPalette", "Tinte", []),
      select("react.rippleTrigger", "Se dispara", "click", [["click", "Al hacer clic"], ["press", "Al presionar"], ["none", "Solo por código"]], inReact)
    ]
  },
  {
    id: "breathing", title: "Respiración", tab: "Ambiente", toggle: toggle("grid.breathing.enabled", "Respiración", false),
    options: [
      range("grid.breathing.speed", "Velocidad", 1, 0.1, 8, 0.1),
      range("grid.breathing.strength", "Fuerza", 0.9, 0, 2, 0.05),
      range("grid.breathing.radius", "Radio horizontal", 120, 10, 800, 10, { unit: "px" }),
      range("grid.breathing.radiusY", "Radio vertical", 120, 10, 800, 10, { unit: "px" }),
      range("grid.breathing.minOpacity", "Opacidad mínima", 0.55, 0, 1, 0.05),
      range("grid.breathing.maxOpacity", "Opacidad máxima", 1, 0, 1, 0.05),
      toggle("grid.breathing.affectHover", "Afecta al puntero", true),
      toggle("grid.breathing.affectImage", "Afecta a la imagen", true),
      toggle("grid.breathing.affectText", "Afecta al texto", true)
    ]
  },
  {
    id: "depth", title: "Profundidad", tab: "Ambiente", hint: "La grilla se inclina hacia el puntero y las celdas grandes sobresalen.",
    toggle: toggle("grid.depth.enabled", "Profundidad", false),
    options: [
      range("grid.depth.tilt", "Inclinación", 12, 0, 45, 1, { unit: "°" }),
      range("grid.depth.relief", "Relieve", 30, 0, 200, 5, { unit: "px" }),
      range("grid.depth.perspective", "Distancia", 1.2, 0.6, 4, 0.1, { hint: "Más cerca se nota más." }),
      range("grid.depth.shade", "Sombra", 0.4, 0, 1, 0.05),
      range("grid.depth.sway", "Vaivén sin puntero", 3, 0, 20, 1, { unit: "°" })
    ]
  },
  { id: "noise", title: "Ruido orgánico", tab: "Ambiente", toggle: toggle("grid.organicNoise.enabled", "Ruido orgánico", false), options: noise("grid.organicNoise") },
  { id: "noise2", title: "Segunda capa de ruido", tab: "Ambiente", toggle: toggle("layer.enabled", "Segunda capa de ruido", false), options: noise("layer") },

  effect("paletteCycle", "Ciclo de paleta", "Todas las celdas cambian de color a la vez.", [
    range("speed", "Velocidad", 0.45, 0, 4, 0.05), palette("palette", "Paleta", [], { hint: "Vacía usa los colores de la grilla." })]),
  effect("chromaticBreathing", "Respiración cromática", "Cada celda cambia de color a su propio ritmo.", [
    range("speed", "Velocidad", 1, 0, 8, 0.1), palette("palette", "Paleta", [], { hint: "Vacía usa los colores de la grilla." })]),
  effect("dissolve", "Disolver", "Apaga celdas al azar.", [
    range("speed", "Velocidad", 0.85, 0, 4, 0.05), range("amount", "Cantidad", 0.35, 0, 1, 0.05)]),
  effect("waveWobble", "Oleaje", "Desplaza las celdas en ondas.", [
    range("amplitude", "Amplitud", 6, 0, 60, 1, { unit: "px" }), range("frequency", "Frecuencia", 0.02, 0.002, 0.1, 0.002),
    range("speed", "Velocidad", 1, 0, 6, 0.1),
    select("direction", "Dirección", "both", [["both", "Ambas"], ["horizontal", "Horizontal"], ["vertical", "Vertical"]])]),
  effect("scanLineReveal", "Barrido de luz", "Una franja recorre la grilla y enciende lo que deja atrás.", [
    select("direction", "Dirección", "horizontal", [["horizontal", "Horizontal"], ["vertical", "Vertical"]]),
    range("speed", "Velocidad", 80, 10, 800, 10), range("bandWidth", "Ancho", 60, 5, 400, 5, { unit: "px" }), toggle("loop", "Repetir", true)], "none"),
  effect("shockwaveBurst", "Onda expansiva", "Un anillo que ilumina las celdas.", [
    select("triggerMode", "Se dispara", "pointerDown", TRIGGERS), range("speed", "Velocidad", 0.85, 0.1, 4, 0.05),
    range("strength", "Fuerza", 0.4, 0, 2, 0.05), range("thickness", "Grosor", 32, 1, 160, 1, { unit: "px" }), range("maxBursts", "A la vez", 16, 1, 64, 1)]),
  effect("glitchRgbSplit", "Interferencia", "Sacude y mezcla colores cerca del puntero.", [
    select("triggerMode", "Se dispara", "pointerDown", TRIGGERS), range("radius", "Radio", 70, 10, 500, 5, { unit: "px" }),
    range("jitterAmount", "Sacudida", 4, 0, 60, 1, { unit: "px" }), range("durationMs", "Duración", 220, 40, 2000, 20, { unit: "ms" }), range("maxBursts", "A la vez", 6, 1, 32, 1)]),
  effect("magneticTrail", "Estela", "El recorrido del puntero sigue atrayendo celdas.", [
    range("radius", "Radio", 90, 10, 400, 5, { unit: "px" }), range("strength", "Fuerza", 1.2, 0, 20, 0.2), range("lifetimeMs", "Duración", 500, 50, 4000, 50, { unit: "ms" }),
    range("maxPoints", "Puntos", 24, 1, 64, 1), range("sampleIntervalMs", "Intervalo", 40, 8, 300, 4, { unit: "ms" })]),
  effect("gravityFallApart", "Derrumbe", "Las celdas caen cuando se apagan.", [
    range("gravity", "Gravedad", 0.0009, 0.0001, 0.005, 0.0001), range("fallDurationMs", "Duración", 650, 100, 3000, 50, { unit: "ms" })], "threshold"),
  effect("constellationConnect", "Constelación", "Brillan más las celdas activas que tienen vecinas.", [
    range("radius", "Radio", 140, 10, 500, 5, { unit: "px" }), range("linkDistance", "Distancia de unión", 45, 5, 200, 5, { unit: "px" }),
    range("maxCandidates", "Celdas evaluadas", 120, 10, 400, 10), range("strength", "Fuerza", 1, 0, 2, 0.05)], "threshold"),
  effect("cursorSpotlight", "Linterna", "Oscurece lo que está lejos del puntero.", [
    range("radius", "Radio", 180, 10, 600, 10, { unit: "px" }), range("falloff", "Transición", 140, 10, 600, 10, { unit: "px" }), range("minOpacity", "Opacidad lejos", 0.12, 0, 1, 0.02)], "none"),

  {
    id: "scroll", title: "Ondas con el scroll", tab: "Página", hint: "Necesita el entorno Página con scroll, montado con React.",
    toggle: toggle("react.scrollRipples.enabled", "Ondas con el scroll", false),
    options: [
      range("react.scrollRipples.intensity", "Intensidad", 1, 0, 4, 0.1, inPage),
      select("react.scrollRipples.direction", "Dirección", "both", [["both", "Ambas"], ["down", "Al bajar"], ["up", "Al subir"]], inPage),
      select("react.scrollRipples.edge", "Origen", "leading", [["leading", "Borde de avance"], ["trailing", "Borde opuesto"], ["center", "Centro"]], inPage),
      range("react.scrollRipples.cooldownMs", "Pausa", 90, 0, 2000, 10, { unit: "ms", ...inPage }),
      range("react.scrollRipples.maxRipples", "Ondas por gesto", 3, 1, 12, 1, inPage)
    ]
  },
  {
    id: "appear", title: "Entrada en pantalla", tab: "Página", hint: "Necesita el entorno Página con scroll, montado con React.",
    toggle: toggle("react.appear.enabled", "Entrada en pantalla", false),
    options: [
      select("react.appear.style", "Estilo", "fade", [["fade", "Aparecer"], ["lift", "Subir"], ["zoom", "Acercar"]], inPage),
      range("react.appear.distance", "Distancia", 24, 0, 120, 2, { unit: "px", ...inPage }),
      toggle("react.appear.once", "Una sola vez", false, inPage),
      toggle("react.appear.ripple", "Onda al entrar", true, inPage),
      toggle("react.appear.play", "Reproducir secuencia al entrar", true, inPage),
      toggle("react.appear.pause", "Pausar secuencia al salir", false, inPage)
    ]
  },
  {
    id: "theme", title: "Tema", tab: "Página", hint: "Los colores que elijas a mano le ganan.", toggle: toggle("react.theme.enabled", "Tema", false),
    options: [select("react.theme.value", "Modo", "dark", [["dark", "Oscuro"], ["light", "Claro"], ["system", "El del sistema"]])]
  },
  {
    id: "state", title: "Estado de interfaz", tab: "Página", hint: "Le gana a todo lo demás mientras está puesto.", toggle: toggle("react.state.enabled", "Estado de interfaz", false),
    options: [select("react.state.value", "Estado", "idle", [["idle", "Reposo"], ["hover", "Puntero encima"], ["active", "Activo"], ["success", "Éxito"], ["error", "Error"], ["loading", "Cargando"]])]
  },
  {
    id: "performance", title: "Calidad", tab: "Sistema",
    options: [
      select("canvas.quality", "Calidad del loop", "medium", [["low", "Baja, 45 Hz"], ["medium", "Media, 60 Hz"], ["high", "Alta, 75 Hz"]]),
      select("canvas.maxPixelRatio", "Densidad máxima", "2", [["1", "1"], ["2", "2"], ["3", "3"]]),
      select("grid.performance.detail", "Detalle", "medium", [["low", "Bajo"], ["medium", "Medio"], ["high", "Alto"]]),
      toggle("grid.performance.viewportCulling", "Omitir fuera de pantalla", true),
      range("grid.performance.cullingPadding", "Margen", 20, 0, 200, 4, { unit: "px" }),
      range("grid.performance.minRenderableSize", "Tamaño mínimo", 0.75, 0.1, 6, 0.05, { unit: "px" }),
      toggle("grid.respectReducedMotion", "Respetar movimiento reducido", true)
    ]
  },
  {
    id: "debug", title: "Panel de depuración", tab: "Sistema", hint: "Necesita React.", toggle: toggle("react.debug.enabled", "Panel de depuración", false),
    options: [select("react.debug.position", "Posición", "top-left", POSITIONS, inReact)]
  }
];
