import { createPixelField, textShape, type PixelField } from "@kinepix/gpu";
import { landscape } from "./landscape";
import { machine } from "./machine";
import { waves } from "./waves";
import { CYAN, DEEP_CYAN, DEEP_ORANGE, ORANGE, STARS, WHITE } from "./palette";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("gl");
const hud = $("hud");
const sections = [...document.querySelectorAll<HTMLElement>("section")];

const title = textShape({
  lines: ["PIXEL", "ENGINE"],
  fontFamily: '"Pixelify Sans",sans-serif',
  colors: { edge: WHITE, top: CYAN, bottom: DEEP_CYAN, side: ORANGE, sideFar: DEEP_ORANGE },
  offsetY: -0.2,
  rest: (builder) => builder.fillWithStars(STARS)
});
const shapes = [landscape, title, machine, waves];

const say = (text: string): void => {
  $("msg").textContent = text;
  $("msg").hidden = !text;
};
const scrollRange = (): number => document.documentElement.scrollHeight - innerHeight;
const readProgress = (): number =>
  Math.max(0, Math.min(1, scrollY / Math.max(1, scrollRange()))) * (shapes.length - 1);
const selectedCount = (): number =>
  Number(document.querySelector<HTMLInputElement>("[name=n]:checked")?.value ?? 80_000);

/** The canvas takes the space above the controls, so they never cover it. */
function fitCanvas(): [number, number] {
  const height = Math.max(200, innerHeight - hud.offsetHeight);
  canvas.style.height = `${height}px`;
  return [innerWidth, height];
}

function syncScroll(field: PixelField): void {
  const progress = readProgress();
  field.setProgress(progress);
  sections.forEach((section, i) => {
    section.style.opacity = String(Math.max(0, 1 - Math.abs(progress - i) * 3.2));
  });
}

function showStats(field: PixelField): void {
  const { count, fps, scriptMs } = field.getStats();
  if (!fps) return;
  $("stat").innerHTML =
    `<b>${count.toLocaleString("es-AR")}</b> píxeles, <b>${Math.round(fps)}</b> fps, ` +
    `<b>${scriptMs.toFixed(1).replace(".", ",")} ms</b> de JavaScript por cuadro`;
}

function listen(field: PixelField): void {
  addEventListener("scroll", () => syncScroll(field), { passive: true });
  addEventListener("pointermove", (e) => field.setPointer([e.clientX, e.clientY]), { passive: true });
  document.documentElement.addEventListener("pointerleave", () => field.setPointer(null));
  addEventListener("pointerdown", (e) => {
    if (!(e.target as Element).closest("#hud")) field.pulse([e.clientX, e.clientY]);
  }, { passive: true });
  $("mode").addEventListener("change", (e) => {
    if ((e.target as HTMLInputElement).value === "on") field.start();
    else field.stop();
  });
  $("count").addEventListener("change", () => {
    field.setCount(selectedCount());
    say("");
  });

  let timer = 0;
  const observer = new ResizeObserver(() => {
    clearTimeout(timer);
    timer = window.setTimeout(() => field.resize(...fitCanvas()), 120);
  });
  observer.observe(document.documentElement);
  observer.observe(hud);
  setInterval(() => showStats(field), 700);
}

/** Hook for scripts/parity.mjs: a repeatable still of the simulation at a given scroll. */
function exposeParityHook(field: PixelField): void {
  const internals = (field as unknown as Record<symbol, {
    reset(count: number): void;
    step(dt: number): void;
    draw(): void;
    gl: WebGL2RenderingContext;
  }>)[Symbol.for("@kinepix/gpu/internals")];
  const seek = (position: number, seconds: number): number => {
    field.stop();
    scrollTo(0, position * scrollRange());
    syncScroll(field);
    for (let i = 0; i < seconds * 40; i++) internals.step(0.025);
    internals.draw();
    internals.gl.finish();
    return internals.gl.getError();
  };
  const shot = (position: number): number => {
    field.setProgress(readProgress());
    internals.reset(selectedCount());
    return seek(position, 2.5);
  };
  Object.assign(window, { __t: { shot, seek } });
}

async function boot(): Promise<void> {
  const font = document.fonts.load('700 80px "Pixelify Sans"', "PIXELENGINE");
  await Promise.race([font, new Promise((done) => setTimeout(done, 1500))]).catch(() => {});
  fitCanvas();
  try {
    const field = createPixelField({
      canvas,
      shapes,
      background: "#15183f",
      onQualityChange: () => {
        $<HTMLInputElement>("n-30").checked = true;
        say("Bajé a 30 mil píxeles para mantener la fluidez en este equipo.");
      },
      onError: () => say("Se perdió el contexto gráfico. Recargá la página.")
    });
    syncScroll(field);
    listen(field);
    exposeParityHook(field);
    field.start();
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
  }
}

void boot();
