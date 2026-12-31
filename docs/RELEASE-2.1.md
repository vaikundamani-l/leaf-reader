# Leaf Reader 2.1 verification

## Shelf and EPUB measurements

Run `npm run benchmark` with Node.js 22 or later and Chrome or Chromium. Set `CHROME_BIN` if necessary. This creates a temporary Chrome profile and disables service workers for the measurement. To reproduce the baseline, run the same benchmark script in a separate checkout of 2.0 at `2c816ac`.

Two paired runs used headless Chromium 143 on Linux against a local HTTP server. The second pair reversed the order. Each run waited for shelf cards, summed decoded JavaScript resource sizes, then opened the 24 MB Tamil Bhagavad Gita three times. The timer stops when the viewer has an iframe and the loading overlay disappears. Indexing finishes before each close.

| Run | Shelf JS | First open | First reopen | Second reopen |
| --- | ---: | ---: | ---: | ---: |
| 2.0 A | 535,958 bytes | 1,229 ms | 960 ms | 792 ms |
| 2.1 A | 217,760 bytes | 1,262 ms | 648 ms | 518 ms |
| 2.1 B | 217,760 bytes | 769 ms | 1,251 ms | 723 ms |
| 2.0 B | 535,958 bytes | 1,218 ms | 1,403 ms | 945 ms |

The initial shelf loaded 59% fewer JavaScript bytes. Both versions requested 40 scripts. Deferred code still ships with offline setup. First-open times varied, including an earlier development run of 2,005 ms. These samples do not establish a first-open speedup.

The recent-book cache holds one archive up to 4 MiB by default, 12 MiB on devices reporting at least 4 GiB of memory and 32 MiB at 8 GiB or above. This limit covers cached archive bytes only. EPUB.js also allocates memory for rendering and indexing. Backgrounding clears the cache. Use Save offline for durable copies.

## Checks

- `npm run test:comfort` covers gesture directions, restored preferences, font validation and cache limits. The browser suite checks deferred vendor scripts, Quiet mode, Escape and the timeline. The dependency test follows static and literal dynamic imports.
- Additional Chromium checks at 320 × 640 opened a saved Walden after a disconnected reload, turned a page in Quiet mode and confirmed that reading preferences survived reloading. An offline ZIP export and restore recovered a changed page-transition preference.
- The large Tamil guide retained 564 indexed locations and reopened twice at the same reading position. The new settings use the same version 1 backup format.
- Physical phones, Safari, Firefox and device-specific font availability remain unverified.
