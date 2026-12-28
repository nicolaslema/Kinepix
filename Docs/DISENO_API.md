# Diseño de la API

Define cómo se usa la grilla sin React y cómo se extiende, antes de programar las etapas C y D de `PLAN_FIX_v1.md`. **Estado: aprobado el 2026-12-26.** Ya está hecho. Las guías son `packages/kinepix/README.md` y `packages/react/README.md`. Los nombres de código van en inglés, como en la librería.

## 1. Usar la grilla sin React

Hoy, sin React hay que crear el motor y el efecto, sumarle el dibujo con WebGL2, y resolver a mano el tamaño, el puntero, la densidad y la pausa fuera de pantalla. Con la propuesta es una llamada, con **las mismas opciones que `PixelGrid`**:

```ts
import { createPixelGrid } from "kinepix";

const grid = createPixelGrid(canvas, { text: "HOLA", noise: true, waveWobble: true });

grid.ripple([200, 100]);
grid.setOptions({ text: "CHAU", noise: true });
grid.destroy();
```

- **Dónde se dibuja:** acepta un `<canvas>`, o cualquier elemento. En ese caso crea el lienzo detrás del contenido, como hace `PixelGrid`.
- **Qué devuelve:** lo mismo que el `ref` de `PixelGrid` (`ripple`, `play`, `pause`, `restart`, `getStep`, `start`, `stop`, `getStats`, `engine`, `effect`), más `setOptions` y `destroy`.
- **`setOptions` recibe todas las opciones**, no solo las que cambian: lo que falta vuelve a su valor por defecto. Es la misma regla que las props de React y que `PixelGridEffect.setOptions`. Los tamaños, las ondas y la secuencia siguen donde estaban.
- **`quality`** solo se elige al crear.
- **Errores:** si no puede arrancar, lanza el error. Si después falla una imagen, avisa por `onError`.
- **Servidor:** importar el paquete no toca `window`; crear la grilla sí.

`@kinepix/react` queda como una capa fina: crea la grilla, le pasa las props y la destruye. Sus props no cambian.

## 2. Dónde vive

**Propuesta: en `kinepix`**, y no en un paquete nuevo como decía el plan.

- Es el nombre que la gente va a instalar primero: `npm install kinepix` tiene que alcanzar para empezar.
- Hoy ese paquete solo reexporta `core` y `effects`, y eso se mantiene para uso avanzado.
- No suma un sexto paquete para versionar y explicar.

Pasaría a depender también de `gpu`, y `react` dependería de `kinepix`:

```
core ── effects ──┐
                  ├── kinepix ── react
gpu ──────────────┘
```

Quien use solo `Engine` no carga el resto, porque los empaquetadores descartan lo que no se usa.

## 3. Los 11 efectos: por nombre

**Propuesta: siguen como opciones (`waveWobble`, `dissolve`...) y no se importan por separado.** Cambia el punto D-5 del plan.

- Los 11 juntos son cerca del 10% del código: unos 4 KB de 40. Usando uno solo se ahorrarían menos de 4 KB.
- A cambio, cada uno necesitaría un `import`, se rompería la API actual y sería más difícil descubrirlos.

Si el peso importa, conviene mirar primero lo más grande: la validación de opciones y el dibujo con WebGL2, que podría cargarse solo cuando hace falta. Se mide en la etapa D.

## 4. Efectos propios

```ts
import { createPixelGrid, defineEffect } from "kinepix";

const sparkle = defineEffect({
  name: "sparkle",
  defaults: { amount: 0.1, color: "#ffffff" },
  create({ options, pointer }) {
    let time = 0;
    return {
      update(delta) { time += delta; },
      apply(cells) {
        for (let i = 0; i < cells.count; i++) {
          if (Math.sin(time * 0.01 + i * 78.2) > 1 - options.amount) cells.setColor(i, options.color);
        }
      }
    };
  }
});

createPixelGrid(canvas, { noise: true, effects: [sparkle({ amount: 0.2 })] });
```

- **En React:** `<PixelGrid effects={[sparkle({ amount: 0.2 })]} />`. Se puede escribir en línea: si cambian las opciones, el efecto sigue y `options` trae los valores nuevos. Se reconoce por `name`.
- **Orden:** después de los 11 de la librería, en el orden de la lista.
- **Dibujo:** funcionan igual con Canvas 2D y WebGL2, porque cambian las celdas y no dibujan.
- **Reposo:** con `isIdle()` la grilla puede descansar. Sin él, se calcula siempre: es seguro, pero gasta más.
- **Avanzado, opcional:** `resize` si guarda algo por celda, y `applyToTravelers` para actuar sobre los píxeles que viajan.
- **Si falla:** se apaga ese efecto y se avisa por `onError`. La grilla sigue andando.

## 5. Qué se puede tocar de cada celda

`cells` es una vista de los datos internos, sin copiarlos. Lo que está en esta lista se mantiene estable; el resto es interno y puede cambiar.

| | Campos |
|---|---|
| Solo lectura | `count`, `columns`, `rows`, `gap`, `x`, `y`, `size` |
| Se pueden cambiar | `targetSize`, `offsetX`, `offsetY`, `opacity`, `setColor(i, color)` |

- `targetSize` es el tamaño al que va la celda; el crecimiento suave lo pone la grilla.
- Los cambios duran un cuadro: en el siguiente se parte de cero. Por eso un efecto que se apaga no deja rastros.
- `setColor` recibe un color CSS. Por dentro son números, así que repetir un color no cuesta.
- `columns` y `rows` hoy no están en esos datos: hay que agregarlos.

## 6. Qué dejaría afuera por ahora

- **Influencias propias (D-2):** un efecto propio ya puede encender celdas con `targetSize`. Se agregan si aparece un caso que no se pueda resolver así.
- **`defineTransition` y `defineNoise` (D-3):** nadie los pidió, y cada uno es una promesa que después hay que mantener.
- **Esquema único (D-6):** no hace falta para C. Las pruebas ya avisan si falta una opción en algún lado.

## Decisiones aprobadas

1. `createPixelGrid` va en `kinepix`, y `react` pasa a depender de él.
2. `setOptions` recibe todas las opciones.
3. Los 11 efectos siguen por nombre, sin importarse por separado.
4. Los efectos propios se crean con `defineEffect` y se pasan en `effects`.
5. La lista de campos estables de la sección 5.
6. Quedan afuera D-2, D-3 y D-6 hasta que hagan falta.
