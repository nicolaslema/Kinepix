# Kinepix en React

Dos componentes con los mismos criterios:

- **`PixelGrid`** (`@kinepix/react`): una grilla de píxeles que reacciona al puntero. Para fondos, tarjetas, títulos y botones. Podés usar varias por página.
- **`PixelField`** (`@kinepix/gpu/react`): píxeles que viajan entre formas con profundidad. Para una escena principal. Tiene su propia guía en `packages/gpu/README.md`.

Esta guía es de `PixelGrid` y va de lo más simple a lo avanzado. Todos los ejemplos se compilan en cada verificación (`npm run typecheck`), así que están al día.

## 1. Lo mínimo

```tsx
import { PixelGrid } from "@kinepix/react";

export function Fondo() {
  return (
    <div style={{ height: 400 }}>
      <PixelGrid preset="card-soft" />
    </div>
  );
}
```

`PixelGrid` ocupa todo su contenedor y se adapta solo cuando cambia de tamaño. **Lo único que necesita es que el contenedor tenga alto.** Si no lo tiene, avisa en la consola.

## 2. Texto, imagen y contenido

```tsx
import { PixelGrid } from "@kinepix/react";

export function Portada() {
  return (
    <PixelGrid text="HOLA" noise breathing style={{ height: 420, borderRadius: 16 }}>
      <a href="/precios">Ver precios</a>
    </PixelGrid>
  );
}
```

- **`text` e `image`** se dibujan con los píxeles y toman el mayor tamaño que entra. Con los dos, se ven juntos.
- **El contenido va adentro**, como en cualquier `div`. Los botones y enlaces funcionan, y la grilla sigue reaccionando al puntero por detrás.
- **`style`, `className` e `id`** son del contenedor. El fondo es transparente: se ve el de tu CSS, o usá `background`.

## 3. Cada función se prende, se apaga o se ajusta

Todas aceptan `true`, `false` o un objeto con sus valores:

```tsx
import { PixelGrid } from "@kinepix/react";

export function Ajustes() {
  return (
    <PixelGrid
      preset="card-ripple"
      colors={["#0ea5e9", "#22d3ee", "#6366f1"]}
      gap={10}
      hover={{ radius: 160, displace: 12 }}
      ripple={{ speed: 0.4, trigger: "press" }}
      breathing={false}
      waveWobble
      dissolve={{ amount: 0.2 }}
    />
  );
}
```

`hover` y `ripple` vienen prendidos. El resto viene apagado, salvo lo que encienda el `preset`.

| Grupo | Props |
|---|---|
| Aspecto | `preset`, `theme`, `state`, `colors`, `background`, `gap`, `expandEase`, `breathSpeed` |
| Contenido | `text`, `image`, `sequence` |
| Interacción | `hover`, `magnetic`, `ripple`, `pointer` |
| Ambiente | `breathing`, `noise`, `depth` |
| Efectos | `paletteCycle`, `chromaticBreathing`, `dissolve`, `waveWobble`, `scanLineReveal`, `shockwaveBurst`, `glitchRgbSplit`, `magneticTrail`, `gravityFallApart`, `constellationConnect`, `cursorSpotlight` |
| Página | `scrollRipples`, `appear` |
| Sistema | `reducedMotion`, `drawing`, `quality`, `maxPixelRatio`, `performance`, `debug` |
| Avisos | `onRipple`, `onError` |

Tu editor muestra cada opción con su explicación y su valor por defecto. Para probarlas a mano, `npm run dev` abre el playground, que genera el código de lo que armes.

Si algo se contradice, gana el más específico: `preset` < `theme` < tus props < `state`.

## 4. Cambios en vivo

Cambiar una prop actualiza la misma grilla, sin reiniciarla: conserva tamaños, ondas y secuencia. Podés escribir los objetos en línea, porque solo se aplica lo que cambió de verdad.

```tsx
import { useState } from "react";
import { PixelGrid } from "@kinepix/react";

export function Envio() {
  const [estado, setEstado] = useState<"idle" | "loading" | "success">("idle");
  const enviar = async () => {
    setEstado("loading");
    await fetch("/api/enviar", { method: "POST" });
    setEstado("success");
  };
  return (
    <PixelGrid preset="card-soft" state={estado} style={{ height: 200 }}>
      <button onClick={enviar}>Enviar</button>
    </PixelGrid>
  );
}
```

La única excepción es `quality`, que crea una grilla nueva.

## 5. Secuencias

Textos e imágenes que se transforman uno en otro:

```tsx
import { PixelGrid } from "@kinepix/react";

export function Secuencia() {
  return (
    <PixelGrid
      background="#15183f"
      sequence={[
        { text: "UNO", holdMs: 1500, transition: "travel" },
        { image: "/logo.png", transition: "dissolve", durationMs: 800 },
        { text: "DOS", image: "/fondo.png", blend: "multiply" }
      ]}
    />
  );
}
```

`transition` dice cómo se pasa al paso siguiente:

| Valor | Qué se ve |
|---|---|
| `"travel"` | Los mismos píxeles vuelan de una forma a la otra, y llegan con su color |
| `"morph"` | Las celdas crecen y se achican en su lugar (por defecto) |
| `"fade"` | Un fundido |
| `"dissolve"` | Cambian de a una, al azar |

`"travel"` luce más con `durationMs` de 1500 o más. Con movimiento reducido se usa un fundido.

Para que no se repita o no empiece sola, usá `sequence={{ steps: [...], loop: false, autoplay: false }}`.

Para ir a un paso desde tu código, usá `ref.current.goTo(2)`; con `onStep` te enterás de cada cambio. Y para que la secuencia siga el scroll, en los dos sentidos:

```tsx
import { useRef } from "react";
import { PixelGrid, getScrollProgress } from "@kinepix/react";

const pasos = [{ text: "UNO", transition: "travel" as const }, { text: "DOS" }, { text: "TRES" }];

export function Historia() {
  const seccion = useRef<HTMLElement>(null);
  return (
    <section ref={seccion} style={{ height: "300vh" }}>
      <div style={{ position: "sticky", top: 0, height: "100vh" }}>
        <PixelGrid sequence={{ steps: pasos, progress: () => getScrollProgress(seccion.current, pasos.length - 1) }} />
      </div>
    </section>
  );
}
```

El lector de pantalla lee el `text` o los textos de la secuencia. Con `aria-label` decís otra cosa, y con `aria-label=""` queda como decoración.

## 6. Profundidad

```tsx
import { PixelGrid } from "@kinepix/react";

export function Relieve() {
  return <PixelGrid text="HOLA" noise={{ strength: 0.4 }} depth={{ tilt: 18, relief: 60 }} />;
}
```

La grilla se inclina hacia el puntero y las celdas grandes sobresalen, así que `noise`, `text` e `image` se vuelven un relieve. Sin puntero, se mece despacio.

| Opción | Qué hace | Por defecto |
|---|---|---|
| `tilt` | Grados de inclinación | `12` |
| `relief` | Cuánto sobresale una celda llena, en píxeles | `30` |
| `perspective` | Distancia: con menos, se nota más | `1.2` |
| `shade` | Cuánto se oscurece lo lejano, de 0 a 1 | `0.4` |
| `sway` | Grados del vaivén sin puntero | `3` |

Para cubrir el lienzo inclinada, la grilla usa celdas extra: un 33 % más con 12 grados y un 76 % más con 20.

## 7. Control desde tu código

`ref` da acceso a la grilla:

```tsx
import { useRef } from "react";
import { PixelGrid, type PixelGridHandle } from "@kinepix/react";

export function Control() {
  const grid = useRef<PixelGridHandle>(null);
  return (
    <>
      <PixelGrid ref={grid} sequence={[{ text: "A" }, { text: "B" }]} style={{ height: 300 }} />
      <button onClick={() => grid.current?.ripple()}>Onda desde el centro</button>
      <button onClick={() => grid.current?.ripple([40, 40])}>Onda desde un punto</button>
      <button onClick={() => grid.current?.pause()}>Pausar</button>
      <button onClick={() => grid.current?.play()}>Seguir</button>
      <button onClick={() => grid.current?.restart()}>Volver al principio</button>
    </>
  );
}
```

También tiene `stop()` y `start()` para congelar el lienzo, `getStep()`, y `getStats()` con celdas, cuadros por segundo y qué lo está dibujando.

## 8. Scroll, tema y accesibilidad

```tsx
import { PixelGrid } from "@kinepix/react";

export function Seccion() {
  return (
    <PixelGrid
      theme="system"
      noise={{ strength: 0.5 }}
      scrollRipples
      appear={{ style: "lift", once: true }}
      aria-label="Logo de la empresa"
      image={{ src: "/logo.png", fit: 0.5 }}
    />
  );
}
```

- **Movimiento reducido:** si la persona lo pidió en su sistema, se apagan la respiración, las ondas, el imán, el temblor y la inclinación. Se cambia con `reducedMotion`.
- **Lectores de pantalla:** leen el `text`, o los textos de la secuencia. Con `aria-label` decís otra cosa, y con `aria-label=""` el lienzo se ignora: usalo si el mismo texto ya está en la página.
- **Tema propio:** `theme={{ colors, background, hoverTint, rippleTint }}`.

## 9. Tu propio lienzo

`usePixelGrid` acepta las mismas opciones y te deja armar el marcado:

```tsx
import { usePixelGrid } from "@kinepix/react";

export function Propio() {
  const { canvasRef, grid, error } = usePixelGrid({ text: "HOLA", noise: true });
  if (error) return <p>HOLA</p>;
  return (
    <figure>
      <canvas ref={canvasRef} style={{ width: "100%", height: 300 }} />
      <figcaption onClick={() => grid?.ripple()}>Tocá acá</figcaption>
    </figure>
  );
}
```

El tamaño del lienzo se define con CSS.

Para lo que las props no cubren, el `ref` y `grid` dan acceso a `effect` y `engine`, por ejemplo para sumar tus propias entidades:

```tsx
import { useEffect, useState } from "react";
import { SpriteEntity } from "@kinepix/core";
import { PixelGrid, type PixelGridHandle } from "@kinepix/react";

export function ConEntidad() {
  const [grid, setGrid] = useState<PixelGridHandle | null>(null);
  useEffect(() => {
    if (!grid) return;
    const marca = new SpriteEntity(20, 20, "white");
    grid.engine.addEntity(marca);
    return () => grid.engine.removeEntity(marca);
  }, [grid]);
  return <PixelGrid ref={setGrid} noise />;
}
```

## 10. Rendimiento

- **Dibujo automático:** usa WebGL2 cuando conviene y Canvas 2D cuando no. `debug` muestra cuál está activo.
- **Fuera de pantalla no trabaja**, y en reposo casi tampoco.
- **En el celular, el texto se adapta solo:** si el lienzo mide menos de 600 px de ancho, la grilla achica `gap` hasta que se lea, sin bajar de 4. Con `legibleText={false}` respeta el tuyo.
- **`gap` es lo que más pesa:** la mitad de separación son cuatro veces más celdas.
- **Si hace falta aliviar:** subí `gap`, bajá `maxPixelRatio` a `1` o usá `quality="low"`.

## 11. Problemas comunes

| Qué pasa | Por qué |
|---|---|
| No se ve nada | El contenedor no tiene alto, o no hay nada encendido: sumá `noise`, `text` o un `preset` |
| El texto se lee mal | Las celdas son grandes para ese tamaño: bajá `gap` a 4 o 5, o usá colores con más contraste |
| La imagen no aparece | Viene de otro sitio sin permiso (CORS), o la ruta está mal: `onError` lo informa |
| Un color no se ve | Es una variable CSS: el lienzo no las lee. Pasá el valor |
| Next.js | Se puede importar desde un Server Component, pero las funciones como `onRipple` necesitan un componente con `"use client"` |
