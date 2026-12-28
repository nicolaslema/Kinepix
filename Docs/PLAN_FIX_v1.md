# Plan de correcciones y crecimiento, versión 1

Sale del análisis completo del 2026-12-24, sobre `develop` en `98e890e`. Continúa a `PLAN.md`, que ya está terminado. Revisado el 2026-12-26.

**Objetivo:** que Kinepix se pueda publicar sin errores conocidos, y después abrirlo para que otros lo usen y lo extiendan.

## Cómo trabajamos
- Una rama por etapa, desde `develop`. Al final de cada una se frena hasta tener aprobación.
- Cada error se corrige con una prueba que falla antes del arreglo y pasa después.
- Una etapa está terminada cuando pasan `npm run verify`, `check:use-client`, `check:size`, `test:visual` y las pruebas en Chrome que correspondan.
- Los cambios de comportamiento se anotan en `CHANGELOG.md` y `MIGRATION.md`.
- Nada se publica en npm ni se sube a `main` sin aprobación.

## Avance
- [x] Etapa A: errores confirmados
- [x] Etapa A2: reposo sin dibujo
- [x] Etapa B: paquetes listos
- [x] Diseño de la API
- [x] Etapa C: entrada simple sin React
- [x] Etapa D: extensiones y peso
- [x] Etapa E: crecimiento (lo previsto antes de publicar)
- [ ] Etapa final: publicar

---

## Etapa A: errores confirmados

Rama: `feature/fix-v1`. Los errores se reprodujeron en Chrome, salvo donde se aclara.

### Imágenes
- [x] **A1. Imágenes de otro dominio.** Fallan aunque el servidor dé permiso.
  - Medido: `getImageData failed`, 0 celdas.
  - Arreglo: `crossOrigin = "anonymous"` antes de `src`, como ya hace `imageShape` en `gpu`.
  - Dónde: `packages/effects/src/influences/Masks/ImageMaskInfluence.ts`.
  - Listo cuando: una imagen con permiso CORS se dibuja, y sin permiso avisa por `onError`.
- [x] **A2. Logos con fondo transparente.** Con el modo por defecto (`invert`) se ven como un bloque lleno.
  - Medido: 2500 de 2500 celdas encendidas; con `alpha` son 637.
  - Arreglo: multiplicar por la opacidad en `invert`, `luminance` y `threshold`.
  - Dónde: mismo archivo, `generateMask`.
  - Listo cuando: lo transparente queda apagado y las imágenes opacas dan lo mismo que hoy.
- [x] **A3. Desenfoque de imagen.** Congela la página y, con radios decimales, arruina la máscara.
  - Medido en 1024 × 1024: 2,7 s con radio 8; con 1,5 tarda 3,9 s y todos los valores son `NaN`.
  - Arreglo: usar `boxBlur`, que ya usa el texto, y borrar `applyBlur`.
  - Listo cuando: el tiempo no depende del radio y no hay `NaN`.

### Motor
- [x] **A4. Transiciones por celda.** `fade`, `morph` y `dissolve` trabajan por píxel del área de las máscaras, no por celda. Eso causa un tirón al empezar, y otro en cada cambio de tamaño durante la transición, que además retiene arreglos para siempre.
  - Medido en Node, con máscaras sintéticas de 1920 × 1080: 95 ms al empezar, 410 ms con una imagen muy detallada, y 3,8 ms por cuadro (`fade` y `morph`).
  - Medido: 100 cambios de tamaño dejan 297 arreglos guardados. A pantalla completa, cada uno pesa unos 8 MB.
  - Arreglo: mezclar las dos máscaras al consultar cada celda, y borrar los arreglos y su reserva.
  - Dónde: `packages/effects/src/entities/pixel-grid/internal/timeline-transition-mask.ts`.
  - Listo cuando: no quedan arreglos por píxel, se midió el tirón antes y después, y la imagen es la misma.
  - Resultado a 1920 × 1080: el arranque baja de 117 a 9 ms, y de 640 a 34 ms con imágenes detalladas; cada cuadro, de 7 a 2,6 ms. Lo que lee cada celda se guarda, porque leerlo siempre llevaba el cuadro a 32 ms. La diferencia de imagen es de 0,000002 como máximo.
- [x] **A5. Recursos al quitar una grilla.** `removeEntity` no los libera, ni tampoco destruir el motor después.
  - Medido: el dibujante recibe 0 llamadas a `dispose`.
  - Decisión: ver D1.
  - Visto en el código, falta reproducirlo: si una entidad falla al destruirse, las demás no se liberan; y quitar una entidad durante `update` saltea a la siguiente.
  - Dónde: `packages/core/src/scene/Scene.ts`.
- [x] **A6. Error en una entidad.** Congela todo y `start()` no lo recupera.
  - Medido: `isRunning()` sigue en `true` sin más cuadros.
  - Decisión: ver D2.
  - Visto en el código: `Engine.render` hace `ctx.save()` sin `try/finally`, y tras un error el lienzo puede quedar con transformaciones acumuladas.
  - Dónde: `packages/core/src/core/GameLoop.ts` y `Engine.ts`.
  - Listo cuando: después de un error, `start()` vuelve a dibujar en el lugar correcto.
- [x] **A7. `clearColor: null`.** Da fondo negro en vez de transparente.
  - Arreglo: usar `"black"` solo si la opción no se pasó.
  - Dónde: `packages/core/src/core/Engine.ts`.
- [x] **A8. Cambio de densidad de pantalla.** Al pasar a otro monitor, la grilla queda borrosa.
  - Medido: lienzo de 400 px; deberían ser 800.
  - Arreglo: seguir los cambios de `devicePixelRatio`. Revisar también `PixelField`, que por el código parece tener el mismo problema; falta reproducirlo.
  - Resultado: `PixelField` tenía el mismo problema. Los dos se probaron con el zoom real del navegador.
  - Dónde: `packages/react/src/usePixelGrid.ts`.

**Orden:** A7, A1, A2, A3, A4, A5, A6, A8.

---

## Etapa A2: reposo sin dibujo

Rama: `feature/fix-v1`. Va aparte porque es el cambio más delicado.

- [x] **A9. Redibujo en reposo.** Una grilla quieta se dibuja igual en cada cuadro, con Canvas 2D y con WebGL2.
  - Medido con Canvas 2D: unos 65.000 rectángulos por segundo con un texto quieto en 400 × 400.
  - Con WebGL2 no se reenvían las celdas, pero se dibuja y se copia el resultado. En Firefox esa copia cuesta unos 15 ms a pantalla completa.
  - Arreglo: no limpiar ni dibujar si nada cambió. Cuidado con otras entidades, tareas del `Scheduler` y la cámara.
  - Listo cuando: en reposo no hay dibujo con ninguno de los dos, y todo vuelve al mover el puntero, cambiar opciones o tamaño.
  - Resultado, en Chrome: cero dibujo en reposo con los dos. La captura en reposo es idéntica a la redibujada. Las entidades propias se dibujan siempre, salvo que implementen `getRenderVersion`.

---

## Etapa B: paquetes listos

### Paquetes
- [x] B1. Tipos separados para ESM y CommonJS en `exports`, incluido `@kinepix/gpu/react`. Hoy `publint` avisa en los cuatro paquetes.
- [x] B2. `LICENSE` en cada paquete, y README en `core` y `effects`.
- [x] B3. `publint` y `attw` como control de CI.
  - `npm run check:packages`. Los cinco paquetes pasan sin avisos.

### Versiones
- [x] B4. Elegir la versión inicial (ver D3) y ordenar el changelog, que llega a 1.0.21 cuando los paquetes dicen 1.0.0.
  - Los cinco paquetes están en `0.1.0`, y `check:packages` falla si no coinciden. El historial de Pixel Engine pasó a `Docs/history/`.

### CI y calidad
- [x] B6. Probar en Firefox y WebKit. WebKit ayuda, pero no reemplaza a Safari real.
  - `npm run test:playground -- --browser=firefox` o `webkit`: 31 controles sin fallas en cada uno.
- [x] B7. Mínimo de cobertura, y no correr las mismas pruebas dos veces.
- [x] B8. Alarma si el rendimiento empeora.
  - `npm run check:performance`: compara contra un bucle fijo de la misma máquina, y falla cerca del doble de lo que tarda hoy.
- [x] B15. Medir una página con 10 y 20 grillas visibles a la vez.
  - 20 grillas animadas: 138 cuadros por segundo con WebGL2 y 51 con Canvas 2D, a 144 Hz. En `RENDIMIENTO.md`.
- [x] B9. Revisar vulnerabilidades de las dependencias.
  - Lo que instalan los usuarios tiene 0 vulnerabilidades. En las herramientas quedó 1 leve, de 25.

### Documentación
- [x] B10. Inglés en todo el repo, menos en `Docs/`. También el playground y los ejemplos.
- [x] B11. `CONTRIBUTING.md`, `SECURITY.md` y plantillas de issues.
- [x] B12. Actualizar `Docs/pixel-engine.md`, que está fuera del repo y quedó en la etapa anterior.


---

## Diseño de la API

Aprobado el 2026-12-26: [`DISENO_API.md`](DISENO_API.md).

Un documento corto, antes de programar C: C1 fija cómo se pasan las opciones y D-5 podría cambiarlo. Se frena hasta tener aprobación.

- [x] Cómo se pasan los efectos: por nombre (D-5).
- [x] Forma de `defineEffect` y qué partes del buffer son públicas (D-1 y D-4).
- [x] Dónde vive `createPixelGrid`: en `kinepix`.

---

## Etapa C: entrada simple sin React

- [x] C1. `createPixelGrid(canvas, opciones)`, con las mismas opciones que `PixelGrid`. Resuelve tamaño, densidad, puntero, pausa fuera de pantalla y dibujo automático.
- [x] C2. Mover ahí presets, temas, estados y la resolución de opciones. `resolve.ts` y `looks.ts` ya no usan React.
- [x] C3. Separar de React la lógica de `useAppear` y `useScrollRipples`.
- [x] C4. Dejar `@kinepix/react` como una capa fina encima, sin cambiar sus props.
- [x] C5. Guía sin React, con ejemplos que se compilan: `packages/kinepix/README.md`.

**Listo cuando:** las pruebas actuales de React pasan sin cambios y la misma escena se arma sin React con una sola llamada.

---

## Etapa D: extensiones y peso

Cambia la API, así que va antes de la 1.0.

- [x] D-1. `defineEffect`: efectos propios. Partir de la interfaz interna `PixelGridPostEffect`.
- [ ] (en espera) D-2. Influencias propias dentro de `PixelGridEffect`. Hoy se exportan las piezas, pero no se pueden sumar.
- [ ] (en espera) D-3. `defineTransition` y `defineNoise`.
- [x] D-4. Definir qué partes del buffer de celdas son públicas y estables: `Cells` y `GridCells`, en `custom-effect.ts`.
- [x] D-5. Bajar el peso: medido, y no se cambia nada. Cargar aparte el dibujo con WebGL2 (4,3 KB de 41) retrasaría una descarga que casi todos hacen igual, y toda la validación pesa 5,5 KB. Hoy `PixelGrid` suma 42 KB (minificado y gzip, sin React) aunque se use uno solo. Los 11 efectos son cerca del 10% del código, y con ruido, viaje y profundidad se llega al 20%.
- [ ] (en espera) D-6. Un esquema único de opciones que genere tipos, validación, documentación y controles del playground.

**Listo cuando:** un efecto de ejemplo, fuera del repo, funciona con Canvas 2D y WebGL2. Se descartó que una grilla sin efectos pesara menos: ver D-5.

---

## Etapa E: crecimiento

E1 (playground en la web) pasó a la etapa final, porque es publicar.

**Según lo que pida la gente**, sin compromiso:
- E2. Contenido nuevo: texto de varias líneas, SVG, video y dibujo libre con una función.
- [x] E3. Secuencias controlables: `goTo`, `progress` con `getScrollProgress`, y `onStep`.
- E4. Semilla para obtener siempre el mismo resultado.
- [x] E5. Accesibilidad: usa `text` cuando no hay `aria-label`.
- E6. Web Component, Vue y Svelte.

---

## Etapa final: publicar

Todo lo que tiene que ver con npm y con equipos reales, junto y al final.

- [ ] B13. Probar en un Android, un iPhone, Safari y una computadora con placa integrada.
  - 2026-12-26: en un celular real anda a 50-60 fps. El texto no se leía con separación 8: ahora se adapta solo en lienzos angostos (`legibleText`).
- [x] B14. Organización en npm e imagen del README.
- [ ] B5. Publicación desde GitHub en vez de cinco comandos a mano.
  - Hecho el flujo (`release.yml`), sin Changesets: los cinco paquetes comparten versión y un solo registro de cambios, y alcanza con `npm run release:version`. Falta la primera publicación, que es a mano, y dar permiso a GitHub en npm.
  - Preparado: `kinepix` ya está en `packages/kinepix`, porque Changesets no versiona la raíz del repo. La raíz ahora es privada.
- [ ] E1. Landing page propia en Vercel, después de publicar en npm. Reemplaza al playground en la web.
- [x] Revisar los README: instalación desde npm, sin los avisos de "todavía no publicado".

**Listo cuando:** un proyecto nuevo instala desde `next` y funciona, sin avisos de empaquetado.

---

## Decisiones pendientes

- **D1. Qué hace `removeEntity` (A5).** Aplicada: libera los recursos, con `{ keep: true }` para conservarlos si la entidad se va a volver a agregar.
- **D2. Qué hace el motor ante un error (A6).** Aplicada: se detiene de forma limpia, informa el error y permite `start()` de nuevo.
- **D3. Versión inicial (B4).** Aplicada: `0.1.0`, con la etiqueta `next`, hasta terminar la etapa D.
- **D4. Dónde vive `createPixelGrid` (C1).** Aplicada: en `kinepix`, sin sumar un paquete.

## Fuera de este plan
WebGPU, Web Workers y cálculo en la placa. Las mediciones de `RENDIMIENTO.md` no los justifican; se reabre si un celular real va lento.
