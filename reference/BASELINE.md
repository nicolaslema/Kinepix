# Baseline (phase 0)

Measured on `5d875aa`, before changing the code. Windows 11, Node 22.22.0, npm 11.5.1.

| Command | Result |
| --- | --- |
| `npm ci` | passes |
| `npm run verify` | passes |
| Tests | 378 of 378, in 53 files |
| Lint | 0 errors, 1 warning (`useDebugHudOverlay.tsx`, `exhaustive-deps`) |
| `node scripts/parity.mjs reference/prototype reference/prototype` | `0.0000 %` in the 10 captures |

Check of the comparison itself: with a spring force of 55 instead of 70, 8 of the 10 captures fail.
`prototype/` is the visual reference and must not change. `prototype/pixel-engine-actual.js` is the original engine of `5d875aa`.
