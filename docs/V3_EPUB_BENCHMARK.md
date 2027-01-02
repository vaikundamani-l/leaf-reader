# Leaf Reader 3.0 · Phase 13 EPUB measurements

Compared the released 2.1 site at `e82f8f1`, the previous React build at `c212fce` and the optimized React build at `e37948f`. The 24 MB illustrated Tamil Gita has 42 spine sections. The Tamil legal guide contains one long XHTML document. The Gita kept **495 locations** and the guide kept **564** across both reopens and the offline reload in all three rounds.

## Median elapsed time in milliseconds

| Book | Build | Open | Index ready | Reopen | Offline open | Next | Reflow |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Illustrated Gita | 2.1 | 431 | 5474 | 330.5 | 404 | 71 | 80 |
| Illustrated Gita | Phase 12 | 421 | 5456 | 350.5 | 359 | 106 | 75 |
| Illustrated Gita | Phase 13 | 353 | 1180 | 134 | 274 | 77 | 70 |
| Tamil legal guide | 2.1 | 4106 | 4259 | 3251.5 | 3820 | 62 | 2154 |
| Tamil legal guide | Phase 12 | 3624 | 3794 | 3665 | 3853 | 51 | 2525 |
| Tamil legal guide | Phase 13 | 1682 | 1721 | 1337 | 1591 | 62 | 1672 |

Compared with Phase 12, median first opens took 16% less time for the Gita and 54% less for the guide. The index appeared 78% sooner for the Gita. The guide’s Next action increased from 51 to 62 ms, matching 2.1. Recheck page-turn latency on physical devices before release.

Each row uses three fresh profiles and six immediate reopens. Lower timings are better. This is a local comparison on one Linux host with Node 24.24 and headless Chromium 158.0.8127.0. Device hardware, fonts and network conditions can change the results. Small differences in Next or resize timings are especially sensitive to frame scheduling.

## Memory and asset lifetime

| Book | Build | Open JS MiB | Closed JS MiB | Closed buffers MiB | Open blobs MiB | Closed URLs | Closed blobs MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Illustrated Gita | 2.1 | 4.4 | 4.2 | 23.8 | 23.1 | 69 | 69.4 |
| Illustrated Gita | Phase 12 | 5.4 | 5.5 | 24.1 | 23.1 | 69 | 69.4 |
| Illustrated Gita | Phase 13 | 5.4 | 5.5 | 24.1 | 1.2 | 0 | 0 |
| Tamil legal guide | 2.1 | 5.6 | 4.3 | 2.4 | 1.9 | 12 | 5.6 |
| Tamil legal guide | Phase 12 | 6.6 | 5.6 | 2.7 | 1.9 | 12 | 5.6 |
| Tamil legal guide | Phase 13 | 6.6 | 5.6 | 2.7 | 1.9 | 0 | 0 |

The first sample is taken after the index appears. The second follows the third close in the same profile. Chromium reports JavaScript heap and backing storage after forced garbage collection. The URL tracker counts unreleased object URLs and sums the original Blob sizes. These figures measure separate resources and cannot be added to estimate process memory. A deliberate, size-limited one-book cache can retain ordinary archive bytes after close. It is cleared on backgrounding and private transfer. Private reads bypass the cache.

## Method

- The [benchmark](../apps/web/tests/epub-benchmark.mjs) serves static builds from a loopback address under `/leaf-reader/`. Each book and build gets an isolated origin and browser context with a working service worker. Each round visits 2.1, Phase 12 and Phase 13 in that order for each book.
- Open measures from the shelf click to an iframe body, hidden loading indicator and reader location in history. Index ready measures from the same click until the location count appears. These checkpoints do not guarantee that every pixel has painted.
- Reopen uses the same profile. Offline open follows **Save offline**, disconnection and a full reload. Next measures time until the reading location changes. Reflow measures from resizing the viewport from 800 × 900 to 390 × 844 until the new column width and loaded fonts are observed.
- The illustrated book uses on-demand images, existing font and stylesheet loading and the original 600-character location spacing. A frame-based queue still yields between sections. The guide benefits from avoiding layout of the initial zero-width frame. Both paths now release archived and rewritten object URLs.
- To repeat, stage 2.1 using `npm run stage` in a separate checkout. Build the two React revisions with `npm run build --prefix apps/web` and preserve distinct output directories. With dependencies installed, run from the current repository root, replacing the example paths with absolute paths to the static sites.

```sh
CHROME_BIN=/path/to/chrome LEAF_ROUNDS=3 npm run benchmark --prefix apps/web -- \
  /path/to/2.1/_site /path/to/phase12/dist /path/to/phase13/dist
```

For a single run of the current build, use `npm run benchmark --prefix apps/web` after building. Set `CHROME_BIN` if Chrome is outside the default location.

<details>
<summary>Individual observations in milliseconds</summary>

| Book | Build | Round | Open | Index ready | Reopen 1 | Reopen 2 | Offline open | Next | Reflow |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Illustrated Gita | 2.1 | 1 | 633 | 5613 | 378 | 405 | 404 | 79 | 80 |
| Illustrated Gita | 2.1 | 2 | 431 | 5421 | 403 | 268 | 376 | 68 | 74 |
| Illustrated Gita | 2.1 | 3 | 413 | 5474 | 283 | 262 | 489 | 71 | 116 |
| Illustrated Gita | Phase 12 | 1 | 421 | 5435 | 378 | 389 | 359 | 139 | 86 |
| Illustrated Gita | Phase 12 | 2 | 514 | 5566 | 297 | 323 | 333 | 94 | 75 |
| Illustrated Gita | Phase 12 | 3 | 407 | 5456 | 437 | 261 | 641 | 106 | 73 |
| Illustrated Gita | Phase 13 | 1 | 265 | 1071 | 129 | 126 | 438 | 89 | 62 |
| Illustrated Gita | Phase 13 | 2 | 382 | 1180 | 139 | 122 | 274 | 77 | 79 |
| Illustrated Gita | Phase 13 | 3 | 353 | 1183 | 206 | 196 | 221 | 72 | 70 |
| Tamil legal guide | 2.1 | 1 | 4106 | 4259 | 2297 | 3107 | 3838 | 68 | 2154 |
| Tamil legal guide | 2.1 | 2 | 4264 | 4424 | 2830 | 3504 | 3165 | 55 | 1692 |
| Tamil legal guide | 2.1 | 3 | 2950 | 3110 | 3396 | 3721 | 3820 | 62 | 2311 |
| Tamil legal guide | Phase 12 | 1 | 3554 | 3711 | 3627 | 3236 | 4119 | 52 | 2617 |
| Tamil legal guide | Phase 12 | 2 | 3624 | 3794 | 3474 | 3785 | 3611 | 40 | 1818 |
| Tamil legal guide | Phase 12 | 3 | 3939 | 4106 | 3796 | 3703 | 3853 | 51 | 2525 |
| Tamil legal guide | Phase 13 | 1 | 1682 | 1721 | 1416 | 1547 | 1591 | 62 | 1415 |
| Tamil legal guide | Phase 13 | 2 | 1511 | 1575 | 1222 | 1177 | 1558 | 43 | 1680 |
| Tamil legal guide | Phase 13 | 3 | 1732 | 1785 | 1384 | 1290 | 2036 | 67 | 1672 |

</details>
