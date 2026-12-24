# Plan de correcciones y crecimiento, versión 1

Sale del análisis completo del 2026-12-24, sobre `develop` en `98e890e`. Continúa a `PLAN.md`, que ya está terminado.

**Objetivo:** que Kinepix se pueda publicar sin errores conocidos, y después abrirlo para que otros lo usen y lo extiendan.

## Cómo trabajamos
- Una rama por etapa, desde `develop`. Al final de cada una se frena hasta tener aprobación.
- Cada error se corrige con una prueba que falla antes del arreglo y pasa después.
- Una etapa está terminada cuando pasan `npm run verify`, `check:use-client`, `check:size`, `test:visual` y las pruebas en Chrome que correspondan.
- Los cambios de comportamiento se anotan en `CHANGELOG.md` y `MIGRATION.md`.
- Nada se publica en npm ni se sube a `main` sin aprobación.

## Avance
- [ ] Etapa A: errores confirmados
- [ ] Etapa B: listo para publicar en `next`
- [ ] Etapa C: entrada simple sin React
- [ ] Etapa D: extensiones y peso
- [ ] Etapa E: crecimiento

---

## Etapa A: errores confirmados

Rama: `feature/fix-v1`. Todos se reprodujeron en Chrome.

### Imágenes
- [ ] **A1. Imágenes de otro dominio.** Fallan aunque el servidor dé permiso.
  - Medido: `getImageData failed`, 0 celdas.
  - Arreglo: `crossOrigin = "anonymous"` antes de `src`, como ya hace `imageShape` en `gpu`.
  - Dónde: `packages/effects/src/influences/Masks/ImageMaskInfluence.ts`.
  - Listo cuando: una imagen con permiso CORS se dibuja, y sin permiso avisa por `onError`.
- [ ] **A2. Logos con fondo transparente.** Con el modo por defecto (`invert`) se ven como un bloque lleno.
  - Medido: 2500 de 2500 celdas encendidas; con `alpha` son 637.
  - Arreglo: multiplicar por la opacidad en `invert`, `luminance` y `threshold`.
  - Dónde: mismo archivo, `generateMask`.
  - Listo cuando: lo transparente queda apagado y las imágenes opacas dan lo mismo que hoy.
- [ ] **A3. Desenfoque de imagen.** Congela la página y, con radios decimales, arruina la máscara.
  - Medido en 1024 × 1024: 2,7 s con radio 8; con 1,5 tarda 3,9 s y todos los valores son `NaN`.
  - Arreglo: usar `boxBlur`, que ya usa el texto, y borrar `applyBlur`.
  - Listo cuando: el tiempo no depende del radio y no hay `NaN`.

### Motor
- [ ] **A4. Memoria en transiciones.** Cambiar el tamaño durante una transición retiene arreglos para siempre.
  - Medido: 100 cambios de tamaño dejan 297 arreglos guardados.
  - Arreglo: poner un límite a la reserva o quitarla.
  - Dónde: `packages/effects/src/entities/pixel-grid/internal/timeline-transition-mask.ts`.
  - Listo cuando: lo retenido tiene un máximo fijo.
- [ ] **A5. Recursos al quitar una grilla.** `removeEntity` no los libera, ni tampoco destruir el motor después.
  - Medido: el dibujante recibe 0 llamadas a `dispose`.
  - Decisión: ver D1.
  - Dónde: `packages/core/src/scene/Scene.ts`.
- [ ] **A6. Error en una entidad.** Congela todo y `start()` no lo recupera.
  - Medido: `isRunning()` sigue en `true` sin más cuadros.
  - Decisión: ver D2.
  - Dónde: `packages/core/src/core/GameLoop.ts`.
- [ ] **A7. `clearColor: null`.** Da fondo negro en vez de transparente.
  - Arreglo: usar `"black"` solo si la opción no se pasó.
  - Dónde: `packages/core/src/core/Engine.ts`.
- [ ] **A8. Cambio de densidad de pantalla.** Al pasar a otro monitor, la grilla queda borrosa.
  - Medido: lienzo de 400 px; deberían ser 800.
  - Arreglo: seguir los cambios de `devicePixelRatio`. Revisar también `PixelField`, que por el código parece tener el mismo problema; falta reproducirlo.
  - Dónde: `packages/react/src/usePixelGrid.ts`.

### Consumo
- [ ] **A9. Redibujo en reposo.** Con Canvas 2D, una grilla quieta se dibuja igual en cada cuadro.
  - Medido: unos 65.000 rectángulos por segundo con un texto quieto en 400 × 400.
  - Arreglo: no limpiar ni dibujar si nada cambió. Cuidado con otras entidades, tareas del `Scheduler` y la cámara.
  - Listo cuando: en reposo no hay dibujo, y todo vuelve al mover el puntero, cambiar opciones o tamaño.
  - Es el más delicado: va último y puede pasar a otra etapa.

**Orden:** A7, A1, A2, A3, A4, A5, A6, A8, A9.

---

## Etapa B: listo para publicar en `next`

### Paquetes
- [ ] B1. Tipos separados para ESM y CommonJS en `exports`, incluido `@kinepix/gpu/react`. Hoy `publint` avisa en los cuatro paquetes.
- [ ] B2. `LICENSE` en cada paquete, y README en `core` y `effects`.
- [ ] B3. `publint` y `attw` como control de CI.

### Versiones
- [ ] B4. Elegir la versión inicial (ver D3) y ordenar el changelog, que llega a 1.0.21 cuando los paquetes dicen 1.0.0.
- [ ] B5. Changesets con los paquetes en grupo `fixed`, y publicación desde GitHub en vez de cinco comandos a mano.

### CI y calidad
- [ ] B6. Probar en Firefox y WebKit. WebKit ayuda, pero no reemplaza a Safari real.
- [ ] B7. Mínimo de cobertura, y no correr las mismas pruebas dos veces.
- [ ] B8. Alarma si el rendimiento empeora.
- [ ] B9. Revisar vulnerabilidades de las dependencias.

### Documentación
- [ ] B10. Inglés como idioma principal para npm; decidir qué queda en español.
- [ ] B11. `CONTRIBUTING.md`, `SECURITY.md` y plantillas de issues.
- [ ] B12. Actualizar `Docs/pixel-engine.md`, que está fuera del repo y quedó en la etapa anterior.

### Equipos reales (a cargo tuyo)
- [ ] B13. Un Android, un iPhone, Safari y una computadora con placa integrada.
- [ ] B14. Organización en npm e imagen del README.

**Listo cuando:** un proyecto nuevo instala desde `next` y funciona, sin avisos de empaquetado.

---

## Etapa C: entrada simple sin React

- [ ] C1. `createPixelGrid(canvas, opciones)`, con las mismas opciones que `PixelGrid`. Resuelve tamaño, densidad, puntero, pausa fuera de pantalla y dibujo automático.
- [ ] C2. Mover ahí presets, temas, estados y la resolución de opciones. `resolve.ts` y `looks.ts` ya no usan React.
- [ ] C3. Separar de React la lógica de `useAppear` y `useScrollRipples`.
- [ ] C4. Dejar `@kinepix/react` como una capa fina encima, sin cambiar sus props.
- [ ] C5. Guía sin React, con ejemplos que se compilan.

**Listo cuando:** las pruebas actuales de React pasan sin cambios y la misma escena se arma sin React con una sola llamada.

---

## Etapa D: extensiones y peso

Cambia la API, así que va antes de la 1.0.

- [ ] D-1. `defineEffect`: efectos propios. Partir de la interfaz interna `PixelGridPostEffect`.
- [ ] D-2. Influencias propias dentro de `PixelGridEffect`. Hoy se exportan las piezas, pero no se pueden sumar.
- [ ] D-3. `defineTransition` y `defineNoise`.
- [ ] D-4. Definir qué partes del buffer de celdas son públicas y estables.
- [ ] D-5. Efectos importables por separado. Hoy `PixelGrid` suma 42 KB (minificado y gzip, sin React) aunque se use uno solo.
- [ ] D-6. Un esquema único de opciones que genere tipos, validación, documentación y controles del playground.

**Listo cuando:** un efecto de ejemplo, fuera del repo, funciona con Canvas 2D y WebGL2, y una grilla sin efectos pesa menos que hoy.

---

## Etapa E: crecimiento

- [ ] E1. Playground publicado en la web, con galería y enlaces para compartir.
- [ ] E2. Contenido nuevo: texto de varias líneas, SVG, video y dibujo libre con una función.
- [ ] E3. Secuencias controlables: ir a un paso, avanzar con el scroll y avisos al cambiar de paso.
- [ ] E4. Semilla para obtener siempre el mismo resultado.
- [ ] E5. Accesibilidad: avisar o usar `text` cuando no hay `aria-label`.
- [ ] E6. Web Component, Vue y Svelte, según lo que pida la gente.

---

## Decisiones pendientes

- **D1. Qué hace `removeEntity` (A5).** Recomiendo que libere los recursos, con una opción para conservarlos si la entidad se va a volver a agregar.
- **D2. Qué hace el motor ante un error (A6).** Recomiendo detenerse de forma limpia, informar el error y permitir `start()` de nuevo.
- **D3. Versión inicial (B4).** Recomiendo `0.x`, con la etiqueta `next`, hasta terminar la etapa D.
- **D4. Dónde vive `createPixelGrid` (C1).** Recomiendo un paquete propio, porque necesita `core`, `effects` y `gpu`.

## Fuera de este plan
WebGPU, Web Workers y cálculo en la placa. Las mediciones de `RENDIMIENTO.md` no los justifican; se reabre si un celular real va lento.
