# Plan: rendimiento, React y efectos originales en la GPU

## Qué encontré
- **Dibujar es el cuello de botella.** En la escena completa (1920 × 1080, 57.600 celdas) dibujar cuesta 25 ms y calcular 14 ms, con dibujo por CPU.
- **WebGL lo resuelve.** En un ensayo aparte, dibujar esa cantidad de celdas en tu RTX 5080 tardó 0,8 ms. Sin placa de video tardó 15 ms.
- **Hay cálculo de sobra.** El ruido "Células" cuesta 33 ms, y una grilla en reposo gasta 3 ms por cuadro sin cambiar nada.
- **React es difícil de usar.** Pide `width` y `height`, por defecto no es responsive, mezcla cuatro capas de configuración y cualquier cambio recrea toda la grilla.

## Etapa 0: preparación
- Crear la rama `feature/gpu-grid-react` desde `develop`.
- Guardar este plan en `Docs/PLAN.md` y las mediciones en `Docs/RENDIMIENTO.md`.
- Ampliar `bench:chrome` para medir cada efecto por separado y tener un antes y un después.

## Etapa 1: rendimiento y robustez
- Calcular el ruido con menos trabajo por celda y no recorrer la grilla cuando nada cambia.
- Guardar los colores como números en vez de textos, necesario para la GPU.
- Cambiar opciones en vivo sin recrear la grilla ni perder tamaños, ondas o secuencia.
- Metas: escena completa en menos de 7 ms de cálculo, "Células" en menos de 10 ms y reposo cerca de 0.
- Robustez: reglas de TypeScript más estrictas, límites de peso para los cuatro paquetes y errores con mensajes claros.

## Etapa 2: los efectos originales con el paquete GPU
- `@kinepix/gpu` suma un dibujante WebGL2 para la grilla. La simulación es la misma, así que funcionan los 11 efectos, las máscaras, las ondas y las secuencias.
- Modo automático: usa WebGL2 y, si no está disponible o se pierde, sigue con Canvas 2D.
- Comparación visual automática entre ambos dibujantes, escena por escena, y un botón en el playground para alternarlos.
- Meta: dibujar 57.600 celdas en menos de 2 ms con placa de video.
- La simulación sigue en el procesador. Pasarla a la GPU es parte de la etapa 5.

## Etapa 3: React nuevo
- Un componente principal, `PixelGrid`, que ocupa su contenedor: `<PixelGrid preset="card-soft" text="HOLA" hover ripple breathing />`.
- Cada opción acepta `true`, `false` o un objeto: `ripple={{ speed: 0.4 }}`. El contenido va adentro, como en cualquier `div`.
- Cambiar una prop actualiza la grilla sin reiniciarla. Un `ref` permite lanzar ondas y controlar la secuencia.
- `usePixelGrid` para quien quiera su propio canvas, con los mismos nombres y criterios que `PixelField`.
- Guía de uso en `Docs/REACT.md`, de lo más simple a lo avanzado, con ejemplos que se comprueban al compilar.

## Etapa 5: posibilidades de la GPU en la grilla
Para que los efectos originales tengan la fluidez y las posibilidades del campo GPU. Se hace antes del cierre, en este orden:
- **5A. Viaje entre máscaras:** en las secuencias, los píxeles encendidos vuelan de una forma a la siguiente.
- **5B. Profundidad e inclinación:** opcionales, según el puntero.
- **5C. Cálculo en la placa:** ruido, puntero, ondas, máscaras y los 11 efectos, para usar muchas más celdas. Se decide después de medir 5A y 5B, porque obliga a mantener dos versiones de cada efecto.

5A y 5B usan el cálculo actual, así que funcionan también con Canvas 2D.

## Etapa 4: cierre
- Actualizar playground, README y migración. Correr todas las pruebas, la paridad y Next.js desde una instalación limpia.

## Decisiones tomadas
- **Componentes viejos** (`PixelGridCanvas`, `PixelCard`, `PixelSurface`): se reemplazan. Nunca se publicaron, así que no quedan versiones obsoletas.
- **Dibujo por defecto en React:** automático. Usa WebGL2 cuando puede y pasa a Canvas 2D si no está disponible o si hay demasiados lienzos en la página.
- **Orden:** la etapa 5 va antes del cierre, para no repetir la revisión final.
- **Ritmo:** al final de cada etapa se frena hasta tener aprobación.

## Avance
- [x] Etapa 0: preparación
- [x] Etapa 1: rendimiento y robustez
- [x] Etapa 2: los efectos originales con el paquete GPU
- [x] Etapa 3: React nuevo
- [x] Etapa 5A: viaje entre máscaras
- [x] Etapa 5B: profundidad e inclinación
- Etapa 5C: cálculo en la placa. Descartada por ahora: las mediciones no la justifican (ver `RENDIMIENTO.md`)
- [x] Etapa 4: cierre
