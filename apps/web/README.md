# Leaf Reader 3.0 alpha

The React application is under development on `v3-react`. The root application and the published Pages site are still 2.1. [Development log](../../docs/V3_PROGRESS.md)

## Run it

Use Node.js 22.13 or newer with npm. From the repository root run

```sh
npm ci --prefix apps/web --ignore-scripts
npm run dev --prefix apps/web
```

Open the local URL printed by Vite. The first run also prepares the pinned PDF.js and Marked files using the root lockfile. After changing root dependencies use `npm ci --ignore-scripts --omit=optional` at the root.

## Try the offline build

```sh
npm run build --prefix apps/web
npm run preview --prefix apps/web
```

The static output in `apps/web/dist` contains the catalogue and locally hosted modules. The service worker is enabled in the production build only. Use a separate browser profile or test origin for experiments. All paths on one origin share IndexedDB. Never use real private books in test fixtures.

## Test it

```sh
# Set CHROME_BIN to the installed Chrome executable if needed.
npm test --prefix apps/web
npm run stage
npm test
```

The web test starts a loopback server with a disposable browser context. It switches from the classic entry to the React build on the same origin and scope, updates the worker and takes the browser offline. It compares book bytes, ID, favorite, bookmark and reading position, checks the two reading modes, exercises each import type, follows saved story links and moves a book into the encrypted library. The [collection checks](tests/collections.mjs) cover mobile and desktop editing, bulk selection, history and data preservation. The suite also checks that private titles stay out of collection search.

The [review tests](tests/study.test.mjs) also run separately with `npm run test:study --prefix apps/web`. The [Vocabulary browser checks](tests/vocabulary.mjs) use a local dictionary response on the classic reader and exercise the offline React deck, exports, deletion, failed saves, private transfer and restore.

The [Insights browser checks](tests/insights.mjs) compare the chart and table, exercise both goal entry points and simulate an interrupted save. They also verify local midnight rollover and the effect of a private transfer and restore on reading time.

The [Settings checks](tests/settings.mjs) export a classic ZIP and restore it into a second, empty browser profile while offline. They check the original bytes and bookmark, invalid files, duplicate detection, stale library writes, private conflicts and the choice to keep local preferences. Chromium simulates install events and storage permission responses.

For an exact release comparison, stage an unmodified release checkout separately with `npm run stage` and set `LEAF_CLASSIC_DIR` to that checkout's absolute `_site` path before the web test. The default uses the classic entry from this branch.

## EPUB performance

After the web build, run `npm run benchmark --prefix apps/web`. The [Phase 13 report](../../docs/V3_EPUB_BENCHMARK.md) includes instructions for comparing multiple static sites, the measured Tamil books and the limits of the memory counters.

The [EPUB adapter](../../src/reader/epub.js) defers eligible illustrations until section serialization and releases blob URLs at close. It depends on the pinned renderer’s resource, archive and serialization APIs. When updating EPUB.js, recheck stylesheet images, indexing delays and zero-width frame initialization. The [offline illustration test](tests/epub.mjs) also checks private bookmark resume and URL cleanup.

## Classic and RealBook turns

Swipe to turn a page. Dragging back or stopping short keeps the current location. Tapping an edge never turns a page. Use the center of the spread for RealBook controls. The two-page layout follows device orientation and keeps the book stationary. Buttons and keyboard controls navigate directly. The reader respects reduced motion.

The [moving sheet](../../src/reader/leaf-curl.js) uses disposable canvases and reads the laid-out EPUB frame. If the next chapter is unavailable in that frame, the paper shows a faint impression of the current page until navigation finishes. No chapter is downloaded for a preview. [Swipe measurements](../../docs/V3_TURN_BENCHMARK.md) cover a long Tamil book in both modes.

## Boundaries

- React owns the shell, responsive navigation, import choices, shelf, grid/list, featured books, collections, Notebook, Vocabulary, Reading Insights, daily goals, Settings and search across saved material. The small TypeScript contract in [runtime.ts](src/runtime.ts) exposes the ordinary shelf. The search reads existing records on demand. No private index is built.
- The [collection editor](src/CollectionDialog.tsx) renders inside the common dialog. Both interfaces share [membership operations](../../src/library/collections.js). A book can be in one collection at a time. Removing a collection clears the membership fields and keeps the books.
- [Notebook](src/Notebook.tsx) reads annotations for ordinary books only. It shows 30 results at a time and exports all matching saved entries. Drafts remain in memory while filtering and are discarded when leaving Notebook. PDF page bookmarks stay in the PDF reader.
- [Vocabulary](src/Vocabulary.tsx) searches saved words, meanings, source books and notes. **Practice** and **Export** use the entire filtered list, including cards beyond the first 30. A word with a book ID must resolve to that ordinary book. A legacy title must identify one ordinary book. Ambiguous and missing sources are left in storage and excluded from the view. Unsourced, Dictionary and Translation lookups can stand alone.
- **Due now** includes new words. **Review again** repeats a card at the end of the session and makes it due today. **Got it** schedules reviews after 1, 3, 7, 14 and then 30 local calendar days. Early practice keeps the original due date. The optional review field is stored on the word and moves with it. Reviewing saved words works offline. New external dictionary and translation requests still need connectivity.
- [Reading Insights](src/Insights.tsx) uses the [shared calendar](../../src/insights/history.js) for the last 14 days, 8 weeks starting on Sundays and 6 months. Each range includes the current period. A minute of reading counts toward a streak. Private sessions are excluded. Time from removed ordinary books stays in the totals.
- Set a daily goal of 1 to 240 whole minutes from Insights or Settings. Both open the [same editor](src/GoalEditor.tsx). If saving fails, the previous goal remains active and you can retry the draft.
- [Shared startup](../../src/app/runtime.js) creates one set of controllers for both applications. It connects the existing history, reading engines, storage, study tools and password-protected library. Current EPUB, PDF, comic and audio engines retain their existing controls.
- The Vite plugin reuses the classic reader and dialog markup, stages only the static site's public file list and fingerprints the offline shell. The two obsolete EPUB.js unload registrations are removed only in the alpha output. The reader still disposes of the rendition explicitly. Recheck this adaptation if the vendor file changes.
- Use `npm run sync:offline` at the root after changing shared assets. Test both entries. The app keeps database version 1 and the established backup format. New storage code must preserve the vault revision checks and avoid copying private data to the public shelf.

## Settings and backups

[Settings](src/Settings.tsx) opens the existing appearance dialog and the React daily goal editor. **View offline books** shows imports and catalogue books saved on this device. Storage estimates include caches. The browser decides whether to grant persistent storage.

**Export full backup** downloads an unencrypted `leaf-backup.zip` for the ordinary library. Keep it in a safe place. It includes imported files, catalogue progress, annotations, vocabulary, reading sessions and preferences. Private Library and downloaded catalogue files are excluded. Catalogue copies can be downloaded again. The existing 350 MiB unpacked archive limit applies.

**Restore backup** opens a [review dialog](src/Backup.tsx). Check the new and matching imports and the counts of new entries. Clear **Use settings and daily goal from this backup** to keep your preferences. Cancel or go back to leave the library unchanged. **Merge backup** keeps existing imports, matches IDs and file hashes, and fills missing catalogue state. A file referencing an ID currently in Private Library is rejected. If another tab has moved a book or restored a backup, reload before retrying.

The [shared restore code](../../src/storage/backup.js) stages new files in memory, then writes them together with metadata and a new shelf revision in one IndexedDB transaction. Large restores still need memory and free storage on the device.

## Accessibility checks

After building, run `node apps/web/tests/accessibility.mjs` for the Chromium check included in the web suite. With matching Playwright browsers installed, repeat with `LEAF_BROWSER=firefox` or `LEAF_BROWSER=webkit`. Set `WEBKIT_BIN` for a custom WebKit launcher. The test exercises keyboard access and focus return, narrow shelf controls, reduced motion and large Tamil text in both reading modes. Real phones and assistive technology still need manual testing.

## Release status

The alpha has no production deployment. Remaining work includes accessibility and physical-device testing, reliability checks, and a release and rollback rehearsal. Keep the live app on 2.1 during these checks.
