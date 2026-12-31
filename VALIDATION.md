# Leaf Reader 2.0 validation

## Upgrade check

Tested on 31 December 2026 with Node.js 24.24 and headless Chromium 143 on Linux. The baseline was Leaf Reader 1.2 at `aa46ec0`. The full local `npm test` run passed all ten suites.

A separate browser exercise installed version 1.2 under `/leaf-reader/`, saved Walden offline, favorited The Secret Garden, imported an EPUB and bookmarked a page. After a service worker update at the same origin, the library had the same 196 entries. The import ID, bytes by length, reading position, bookmark location, favorite and daily goal matched. Both the import and the saved catalogue title appeared in Offline after a disconnected reload. The imported book reopened at the saved position.

A second, fresh browser profile restored the 1.2 ZIP and matched the same metadata and imported EPUB length. Catalogue downloads stay on the original device. Use **Save offline** to download them again on a new device. Ordinary browsing cache entries can expire during an upgrade.

## Measurements

| Measurement | 1.2 | 2.0 |
| --- | ---: | ---: |
| Initial book cards | 195 | 24 |
| Elements inside the shelf | 2,535 | 390 |
| Median time for six search edits at 390 × 844 | 212.0 ms | 32.4 ms |
| Median time for six search edits at 1440 × 940 | 48.7 ms | 34.2 ms |
| Files requested for offline setup, summed before compression | 5.85 MB | 1.15 MB |
| 24 MB Tamil book opening, one full-suite run | 1.6 s | 1.7 s |

For each viewport, two pages in the same Chromium process used the same 195 books with service workers disabled. The benchmark alternated version order, discarded two warm-up rounds and took the median of 13 runs. Each run set the library search field to `a`, `ar`, `art`, `ar`, `a` and then empty. Each edit dispatched an input event and read the shelf bounding rectangle to include synchronous layout. Results measure scripting and layout in an emulated viewport. They exclude network, painting and typing delays.

The offline setup estimate sums the versioned service worker asset list, counting the HTML for both its URLs. The new worker installs a small starter book and fetches other catalogue books on demand. Explicit saves use IndexedDB. The single large-book timings do not establish a speed improvement for EPUB decompression or first display.

## Findings and fixes

| Finding | Change and verification |
| --- | --- |
| Searching recreated the complete shelf and normalized every title repeatedly. | Render in batches and reuse normalized text until the title, author, category or collection changes. A browser test finds a book outside the first batch. |
| Chapter lookup repeatedly scanned all chapter locations. | Sort chapter positions once per book, use binary search and reuse calculated ranges. Cover duplicate and out-of-order positions. |
| Partial indexes could produce changing page totals. | Use section and local page information until the full location index is ready. Keep progress visible with long titles. |
| In-book search waited for every section and could unload shared documents. | Publish highlighted results progressively, support cancellation and avoid unloading the reader's document. A disconnected search of Walden found 151 whole-word matches for “woods”. A Tamil guide search reached the 300-result cap and navigated to a result. |
| The Tamil import test sometimes opened the catalogue edition before the import finished. | Wait for the imported record and open the same ID throughout. The guide retained 564 locations and reopened twice at page 8. The test also requires reaching 100%. |
| A swipe test could land on a verse link or pass because indexing changed the footer. | Find a non-interactive touch area and compare actual EPUB locations before and after gestures. |
| The deployment job listed only four test commands. | The pull request workflow runs the complete npm suite. The deployment workflow should use the same entry point. |

## Reproduce the automated checks

Use Node.js 22 or later and Chrome or Chromium. Set `CHROME_BIN` if needed. Set `ARTIFACT_SCREENSHOTS` to keep integration screenshots outside the source tree.

```sh
npm test
```

| npm script | Coverage |
| --- | --- |
| `test:reading` | Language and shelf filters, offline reads, notebook export and reading history |
| `test:library` | Collections, search, cancellation, chapter lookup and the offline shell |
| `test:navigation` | EPUB links, location validation and recovery |
| `test:regression` | Backups, preferences, close during open and storage errors |
| `test:unit` | Manifest, policy declarations, word cleanup and archive checks |
| `test:epub` | Structure and metadata of eight sample EPUBs |
| `test:categories` | All 195 catalogue paths across 15 categories |
| `test:e2e` | Browser navigation, controls, notes, search, downloads, collections and reading goals |
| `test:large` | Large Tamil EPUB, mobile swipes, continuous scrolling and theme contrast |
| `test:affected` | Imported Tamil guide, chapter ranges, internal link navigation, stable reopen and final pages |

Additional Chromium layout checks covered 16 widths from 320 to 1,920 pixels. Physical phones, Safari, Firefox, installed-device speech voices and external dictionary services were outside this run.
