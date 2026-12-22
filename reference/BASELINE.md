# Línea base (fase 0)

Medida sobre `5d875aa`, antes de modificar el código. Windows 11, Node 22.22.0, npm 11.5.1.

| Comando | Resultado |
| --- | --- |
| `npm ci` | correcto |
| `npm run verify` | correcto |
| Tests | 378 de 378, en 53 archivos |
| Lint | 0 errores, 1 advertencia (`useDebugHudOverlay.tsx`, `exhaustive-deps`) |
| `node scripts/parity.mjs reference/prototype reference/prototype` | `0.0000 %` en las 10 capturas |

Control del comparador: con la fuerza del resorte en 55 en vez de 70, fallan 8 de las 10 capturas.
`prototype/` es la referencia visual y no se modifica. `prototype/pixel-engine-actual.js` es el motor original de `5d875aa`.
