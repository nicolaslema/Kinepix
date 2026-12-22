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
