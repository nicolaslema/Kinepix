import { palette, range, select, toggle, type Group } from "./schema";

export const SHAPE_KINDS = [
  ["landscape", "Landscape"], ["text", "Text"], ["image", "Image"], ["machine", "Machine"], ["waves", "Sea"],
  ["sphere", "Sphere"], ["torus", "Torus"], ["terrain", "Terrain"], ["galaxy", "Galaxy"]
] as const;

export const SHAPE_MOTIONS = [
  ["own", "Its own motion"], ["still", "Still"], ["tilt", "Follows the pointer"], ["spin", "Spins"], ["waves", "Waves"], ["breathe", "Breathes"]
] as const;

export const fieldGroups: Group[] = [
  {
    id: "shapes", title: "Shapes", tab: "Shapes",
    options: [
      {
        type: "shapes", path: "shapes.list", label: "Journey",
        default: [{ kind: "landscape" }, { kind: "text", text: "KINEPIX" }, { kind: "machine" }, { kind: "waves" }]
      },
      palette("shapes.palette", "Colors of text and solids", ["#fff6e6", "#5fe0e0", "#2f97b5", "#ff9452", "#d9623f"], { hint: "Edge, top front, bottom front, side and back." }),
      range("shapes.textDepth", "Text depth", 0.07, 0.01, 0.4, 0.01),
      toggle("shapes.stars", "Stars with the spare pixels", true)
    ]
  },
  {
    id: "journey", title: "Progress", tab: "Shapes",
    options: [
      select("journey.mode", "Controlled by", "auto", [["auto", "Time"], ["manual", "A slider"], ["scroll", "Scroll"]]),
      range("journey.seconds", "Seconds per shape", 4, 1, 12, 0.5, { unit: "s", when: (get) => get("journey.mode") === "auto" }),
      range("journey.progress", "Progress", 0, 0, 1, 0.005, { when: (get) => get("journey.mode") === "manual" })
    ]
  },
  {
    id: "field", title: "Field", tab: "Field",
    options: [
      range("field.count", "Pixels", 80000, 1000, 300000, 1000),
      { type: "color", path: "field.background", label: "Background and fog", default: "#000000" },
      toggle("field.pointer", "Reacts to the pointer", true),
      toggle("field.pulseOnPress", "Pulse on press", true)
    ]
  },
  {
    id: "quality", title: "Quality", tab: "Field",
    options: [
      range("field.maxPixelRatio", "Highest density", 2, 0.5, 3, 0.5),
      toggle("field.adaptive", "Fewer pixels if it is slow", true),
      select("field.reducedMotion", "Reduced motion", "auto", [["auto", "Follow the system"], ["always", "Always"], ["never", "Never"]])
    ]
  }
];
