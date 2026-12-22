import { palette, range, select, toggle, type Group } from "./schema";

export const SHAPE_KINDS = [
  ["landscape", "Paisaje"], ["text", "Texto"], ["image", "Imagen"], ["machine", "Máquina"], ["waves", "Mar"],
  ["sphere", "Esfera"], ["torus", "Toro"], ["terrain", "Terreno"], ["galaxy", "Galaxia"]
] as const;

export const SHAPE_MOTIONS = [
  ["own", "Con su movimiento"], ["still", "Quieta"], ["tilt", "Sigue al puntero"], ["spin", "Gira"], ["waves", "Ondula"], ["breathe", "Respira"]
] as const;

export const fieldGroups: Group[] = [
  {
    id: "shapes", title: "Formas", tab: "Formas",
    options: [
      {
        type: "shapes", path: "shapes.list", label: "Recorrido",
        default: [{ kind: "landscape" }, { kind: "text", text: "KINEPIX" }, { kind: "machine" }, { kind: "waves" }]
      },
      palette("shapes.palette", "Colores del texto y los sólidos", ["#fff6e6", "#5fe0e0", "#2f97b5", "#ff9452", "#d9623f"], { hint: "Borde, frente de arriba, frente de abajo, costado y fondo." }),
      range("shapes.textDepth", "Grosor del texto", 0.07, 0.01, 0.4, 0.01),
      toggle("shapes.stars", "Estrellas con los píxeles sobrantes", true)
    ]
  },
  {
    id: "journey", title: "Avance", tab: "Formas",
    options: [
      select("journey.mode", "Se controla con", "auto", [["auto", "El tiempo"], ["manual", "Un deslizador"], ["scroll", "El scroll"]]),
      range("journey.seconds", "Segundos por forma", 4, 1, 12, 0.5, { unit: "s", when: (get) => get("journey.mode") === "auto" }),
      range("journey.progress", "Avance", 0, 0, 1, 0.005, { when: (get) => get("journey.mode") === "manual" })
    ]
  },
  {
    id: "field", title: "Campo", tab: "Campo",
    options: [
      range("field.count", "Píxeles", 80000, 1000, 300000, 1000),
      { type: "color", path: "field.background", label: "Fondo y niebla", default: "#000000" },
      toggle("field.pointer", "Reacciona al puntero", true),
      toggle("field.pulseOnPress", "Pulso al presionar", true)
    ]
  },
  {
    id: "quality", title: "Calidad", tab: "Campo",
    options: [
      range("field.maxPixelRatio", "Densidad máxima", 2, 0.5, 3, 0.5),
      toggle("field.adaptive", "Bajar píxeles si va lento", true),
      select("field.reducedMotion", "Movimiento reducido", "auto", [["auto", "Según el sistema"], ["always", "Siempre"], ["never", "Nunca"]])
    ]
  }
];
