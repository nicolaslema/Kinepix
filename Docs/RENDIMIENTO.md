# Rendimiento de la grilla

Mediana en milisegundos por cuadro, a 1920 × 1080, en Chrome 159 y Windows 11. El dibujo se mide por CPU, para poder comparar entre corridas: **no equivale a fps**. A 60 Hz hay 16,7 ms por cuadro para todo.

Cómo repetirlo:

```bash
npm run bench:chrome               # escena completa, a varios tamaños
npm run bench:chrome -- --detail   # cada función por separado
```

## Antes de empezar (2026-12-22, `develop` en `ec6923f`)

### Escena completa

| Separación | Densidad | Celdas | Cálculo | Dibujo |
|---|---|---|---|---|
| 8 | 1 | 32.400 | 7,5 | 15,2 |
| 6 | 1 | 57.600 | 14,3 | 25,5 |
| 4 | 1 | 129.600 | 33,1 | 49,6 |
| 8 | 2 | 32.400 | 7,1 | 18,9 |
| 6 | 2 | 57.600 | 14,2 | 30,0 |
| 4 | 2 | 129.600 | 33,3 | 58,4 |

Metas con separación 6 y densidad 1: menos de 7 ms de cálculo, y menos de 2 ms de dibujo con WebGL2 y placa de video.

### Cada función por separado

Separación 6, 57.600 celdas. Los efectos se miden encima del ruido Ondas.

| Función | Cálculo | Dibujo | Meta de cálculo |
|---|---|---|---|
| Reposo | 3,4 | 0,8 | cerca de 0 |
| Ruido Ondas | 9,4 | 25,3 |  |
| Ruido Perlin | 6,3 | 25,8 |  |
| Ruido Células | 33,8 | 23,8 | menos de 10 |
| Ruido Turbulencia | 11,4 | 25,7 |  |
| Máscara de texto | 3,6 | 3,2 |  |
| Respiración | 3,7 | 0,8 |  |
| Puntero reactivo | 10,2 | 24,1 |  |
| 6 ondas a la vez | 9,9 | 26,6 |  |
| `paletteCycle` | 9,4 | 24,6 |  |
| `chromaticBreathing` | 11,1 | 24,3 |  |
| `dissolve` | 11,8 | 23,4 |  |
| `waveWobble` | 12,2 | 25,4 |  |
| `scanLineReveal` | 9,2 | 24,6 |  |
| `magneticTrail` | 11,4 | 24,5 |  |
| `gravityFallApart` | 9,3 | 24,8 |  |
| `constellationConnect` | 9,6 | 24,8 |  |
| `cursorSpotlight` | 10,4 | 25,1 |  |
| `shockwaveBurst` | 10,3 | 24,7 |  |
| `glitchRgbSplit` | 11,1 | 24,6 |  |

### Lectura
- Dibujar cuesta más que calcular en todos los casos con la grilla llena. Por eso la etapa 2 es la que más cambia el resultado.
- Los efectos agregan entre 0 y 3 ms cada uno: ninguno es un problema por sí solo.
- El ruido Células es la excepción: cuesta más del triple que Ondas.
- En reposo se gastan más de 3 ms por cuadro sin que nada cambie en pantalla.

## Etapa 1 (2026-12-22)

Solo cambia el cálculo. El dibujo no se tocó: sus diferencias son variación entre corridas.

### Escena completa

| Separación | Densidad | Celdas | Cálculo antes | Cálculo ahora |
|---|---|---|---|---|
| 8 | 1 | 32.400 | 7,5 | 2,9 |
| 6 | 1 | 57.600 | 14,3 | 5,4 |
| 4 | 1 | 129.600 | 33,1 | 12,3 |
| 8 | 2 | 32.400 | 7,1 | 2,9 |
| 6 | 2 | 57.600 | 14,2 | 5,0 |
| 4 | 2 | 129.600 | 33,3 | 12,4 |

### Cada función por separado

| Función | Antes | Ahora | Meta |
|---|---|---|---|
| Reposo | 3,4 | 0,0 | cerca de 0 |
| Reposo, mientras las celdas todavía crecen | 3,4 | 1,2 |  |
| Ruido Ondas | 9,4 | 1,8 |  |
| Ruido Perlin | 6,3 | 2,3 |  |
| Ruido Células | 33,8 | 3,0 | menos de 10 |
| Ruido Turbulencia | 11,4 | 6,2 |  |
| Máscara de texto | 3,6 | 1,1 |  |
| Respiración | 3,7 | 1,5 |  |
| Puntero reactivo | 10,2 | 3,2 |  |
| 6 ondas a la vez | 9,9 | 2,6 |  |
| `paletteCycle` | 9,4 | 1,9 |  |
| `chromaticBreathing` | 11,1 | 3,6 |  |
| `dissolve` | 11,8 | 4,5 |  |
| `waveWobble` | 12,2 | 4,9 |  |
| `scanLineReveal` | 9,2 | 1,9 |  |
| `magneticTrail` | 11,4 | 4,2 |  |
| `gravityFallApart` | 9,3 | 2,0 |  |
| `constellationConnect` | 9,6 | 2,3 |  |
| `cursorSpotlight` | 10,4 | 3,3 |  |
| `shockwaveBurst` | 10,3 | 3,3 |  |
| `glitchRgbSplit` | 11,1 | 4,0 |  |

"Reposo" ahora se mide después de 400 cuadros, cuando las celdas llegaron a su tamaño final; antes se medía a los 20. La fila siguiente usa la misma medición que antes.

### Peso
`@kinepix/effects` pasó de 29,0 a 35,7 KB (gzip, sin minificar) por las opciones en vivo, las validaciones y el ruido por columnas.

## Etapa 2 (2026-12-22)

Dibujo de la escena completa en una RTX 5080, promedio por cuadro. A diferencia de las tablas anteriores, los dos dibujos usan la placa de video (`npm run bench:chrome -- --gpu`).

| Separación | Densidad | Celdas | Cálculo | Canvas 2D | WebGL2 | Meta |
|---|---|---|---|---|---|---|
| 12 | 1 | 14.400 | 1,4 | 8,9 | 0,2 |  |
| 6 | 1 | 57.600 | 5,7 | 30,1 | 0,4 | menos de 2 |
| 4 | 1 | 129.600 | 12,4 | 62,3 | 0,8 |  |
| 12 | 2 | 14.400 | 1,4 | 7,9 | 0,2 |  |
| 6 | 2 | 57.600 | 5,2 | 28,5 | 0,4 |  |
| 4 | 2 | 129.600 | 11,7 | 62,7 | 0,6 |  |

- **Mismo aspecto:** en las 13 escenas del playground, con densidades 1 y 1,5, ningún píxel difiere más de 8 niveles de 255 respecto de Canvas 2D dibujado por CPU (`npm run test:drawers`). Chrome con placa dibuja las esquinas de cada celda un poco más fuertes, así que ahí hay una diferencia leve, sobre todo en celdas de 1 o 2 píxeles.
- **Firefox 161** (sin ventana): copiar el resultado cuesta unos 15 ms a pantalla completa. Con 57.600 celdas igual conviene (16 contra 22 ms); con pocas celdas a la vista se usa Canvas 2D.
- **Sin placa de video:** se usa Canvas 2D, porque WebGL2 por software tarda lo mismo o más.
- **Sin probar:** Safari y celulares.
- **Peso:** `@kinepix/gpu` pasó de 12,6 a unos 16 KB (gzip, sin minificar).

## Etapa 5A: viaje entre máscaras (2026-12-22)

Un texto que ocupa casi todo el lienzo pasa a otro, con unos 8.900 píxeles en el aire sobre una grilla de 57.600 celdas (`npm run bench:chrome -- --detail --only=travel`).

| | Cálculo, ms |
|---|---|
| Durante el viaje, cuadro típico | entre 1,7 y 2,0 |
| Cuadro más lento, incluido el arranque | entre 7 y 8 |
| Cuadro más lento antes de repartir la preparación | entre 18 y 33 |

La preparación se hace de a una parte por cuadro durante los últimos 200 ms del paso anterior.

## Etapa 5B: profundidad (2026-12-22)

Ruido Ondas a 1920 × 1080 con separación 6, y profundidad con sus valores por defecto (`npm run bench:chrome -- --detail --only=depth`).

| | Celdas | Cálculo, ms |
|---|---|---|
| Sin profundidad | 57.600 | 2,4 |
| Con profundidad | 76.440 | 3,1 |

La inclinación y el relieve se aplican al dibujar. Lo que suma cálculo son las celdas extra alrededor del lienzo, que hacen falta para cubrirlo inclinado:

| Inclinación | Distancia | Celdas |
|---|---|---|
| 8° | 1,2 | 1,2 veces |
| 12° | 1,2 | 1,3 veces |
| 20° | 1,2 | 1,8 veces |
| 22° | 0,9 | 2,2 veces |

## ¿Hace falta la etapa 5C? (2026-12-22)

Solo el cálculo, que es lo que la 5C llevaría a la placa. El procesador lento es una simulación de Chrome (`--throttle`), no un equipo real. A 60 fps hay 16,7 ms por cuadro para todo.

| Caso | Celdas | Ruido | Viaje | Viaje, peor cuadro | Profundidad |
|---|---|---|---|---|---|
| Tamaño de celular (400 × 800), 4 veces más lento | 8.978 | 2,0 | 2,8 | 12,1 | 2,6 |
| Tamaño de celular (400 × 800), 6 veces más lento | 8.978 | 3,9 | 4,2 | 21,7 | 4,1 |
| Pantalla completa (1920 × 1080), 4 veces más lento | 57.600 | 10,5 | 9,1 | 25,3 | 13,5 |

Con profundidad las celdas son más: 11.550 en el celular y 76.440 en pantalla completa.

```bash
npm run bench:chrome -- --detail --only=travel --throttle=4 --size=400x800
```

## Muchas grillas a la vez (2026-12-26)

Grillas de 310 × 240 con separación 6, todas visibles, en Chrome con una RTX 5080 y pantalla de 144 Hz. "Animada" lleva texto, ruido y respiración. "Script" es el JavaScript de todas las grillas por cuadro.

| Grillas | Celdas | Escena | WebGL2 | Script | Canvas 2D | Script |
|---|---|---|---|---|---|---|
| 1 | 2.080 | Animada | 144 fps | 0,3 ms | 144 fps | 0,5 ms |
| 10 | 20.800 | Animada | 144 fps | 1,5 ms | 101 fps | 5,1 ms |
| 20 | 41.600 | Animada | 138 fps | 2,8 ms | 51 fps | 11,5 ms |
| 20 | 41.600 | En reposo | 144 fps | 0,4 ms | 144 fps | 0,7 ms |

En reposo no se calcula ni se dibuja, así que la cantidad casi no importa. Las que están fuera de pantalla se detienen.
