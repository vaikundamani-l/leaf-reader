# Leaf Reader 3.0 · Phase 14 swipe measurements

The new timing reduced median release time from **384 to 281 ms** in Classic and **330 to 260 ms** in RealBook on the Tamil legal guide. Median preview time increased by 1 ms in Classic and 5 ms in RealBook compared with Phase 13. Timing varies with frame scheduling.

## Setup

The [local benchmark](../apps/web/tests/turn-benchmark.mjs) used Node 24.24 and headless Chromium 158 on Linux with touch emulation at 800 × 900. Each of three fresh contexts per build opened the 564-page Tamil guide on a loopback origin. Each mode started from the 71st contents entry and received five forward swipes at the same coordinates. Each row summarizes 15 turns.

| Mode | Build | Median preview (ms) | Median release (ms) | Slowest preview (ms) | Slowest release (ms) |
| --- | --- | ---: | ---: | ---: | ---: |
| Classic | Phase 13 | 38 | 384 | 97 | 429 |
| Classic | Initial curl | 59 | 286 | 136 | 321 |
| Classic | Final curl | 39 | 281 | 97 | 315 |
| RealBook | Phase 13 | 35 | 330 | 100 | 367 |
| RealBook | Initial curl | 58 | 255 | 138 | 322 |
| RealBook | Final curl | 40 | 260 | 71 | 291 |

- Preview starts at the first touch move. Two animation frame callbacks approximate the browser's first opportunity to display the curl. The test confirms a visible sheet before release.
- Release starts at touch end and finishes once the reading location has changed and both visible canvases have been removed. It includes the deliberate animation, EPUB navigation and observation delay.
- Phase 13 (`d0b4906`) and the initial curl (`0904922`) ran in alternating order. The final curl ran separately after replacing repeated curved clipping with a single pass over both margins and reducing the number of narrow strips for small folds. Each run used the same viewport and gesture path.
- These samples describe one local browser. They do not measure physical touch latency, power, memory pressure or frame rate on a phone. The timing includes cold swipes. The samples are too small to establish a performance guarantee.

## Reproduction

From the repository root, install the locked web dependencies and run `npm run build --prefix apps/web` in each checkout. Keep the output directories separate and supply their paths to the current benchmark.

```sh
CHROME_BIN=/path/to/chrome LEAF_ROUNDS=3 node apps/web/tests/turn-benchmark.mjs \
  /path/to/phase13/dist /path/to/initial-curl/dist /path/to/final-curl/dist
```

## Recorded samples

Each pair is preview / release in milliseconds, in swipe order.

| Build | Round | Mode | 1 | 2 | 3 | 4 | 5 |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| Phase 13 | 1 | Classic | 42 / 390 | 35 / 376 | 33 / 383 | 42 / 380 | 35 / 385 |
| Phase 13 | 1 | RealBook | 45 / 313 | 34 / 333 | 35 / 348 | 34 / 319 | 37 / 317 |
| Initial curl | 1 | Classic | 89 / 296 | 52 / 285 | 50 / 296 | 133 / 280 | 53 / 264 |
| Initial curl | 1 | RealBook | 69 / 257 | 55 / 322 | 67 / 252 | 53 / 245 | 51 / 256 |
| Phase 13 | 2 | Classic | 39 / 386 | 38 / 404 | 26 / 370 | 26 / 383 | 32 / 373 |
| Phase 13 | 2 | RealBook | 77 / 367 | 33 / 313 | 33 / 330 | 32 / 322 | 98 / 340 |
| Initial curl | 2 | Classic | 62 / 284 | 77 / 307 | 55 / 278 | 51 / 315 | 64 / 286 |
| Initial curl | 2 | RealBook | 109 / 252 | 59 / 250 | 58 / 252 | 71 / 262 | 69 / 257 |
| Phase 13 | 3 | Classic | 94 / 384 | 97 / 401 | 41 / 385 | 42 / 429 | 32 / 380 |
| Phase 13 | 3 | RealBook | 100 / 354 | 34 / 318 | 94 / 335 | 52 / 312 | 33 / 347 |
| Initial curl | 3 | Classic | 70 / 276 | 56 / 273 | 59 / 291 | 136 / 321 | 48 / 302 |
| Initial curl | 3 | RealBook | 56 / 253 | 55 / 269 | 138 / 249 | 56 / 273 | 49 / 255 |
| Final curl | 1 | Classic | 97 / 271 | 36 / 299 | 33 / 281 | 39 / 259 | 39 / 292 |
| Final curl | 1 | RealBook | 50 / 263 | 36 / 238 | 36 / 235 | 31 / 266 | 40 / 278 |
| Final curl | 2 | Classic | 43 / 259 | 28 / 315 | 26 / 261 | 27 / 258 | 25 / 256 |
| Final curl | 2 | RealBook | 57 / 237 | 31 / 250 | 24 / 236 | 46 / 264 | 34 / 245 |
| Final curl | 3 | Classic | 44 / 282 | 49 / 297 | 44 / 289 | 50 / 273 | 32 / 308 |
| Final curl | 3 | RealBook | 71 / 255 | 50 / 288 | 50 / 270 | 36 / 291 | 48 / 260 |
