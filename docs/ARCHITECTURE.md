# Leaf Reader architecture

Leaf Reader runs as native browser modules. The HTML shell, manifest and service worker stay at the site root so existing installs keep their origin and scope. All URLs are relative to that root, including on GitHub Pages under `/leaf-reader/`. Node.js runs the local server, release checks and tests. The browser loads the source files directly. The backup controller uses a dynamic import. The format loader in `src/shared/formats.js` shares in-flight requests for the two classic vendor scripts. Both remain part of the offline shell.

## Start here

[main.js](../src/main.js) loads the local library, connects the controllers, applies the saved theme and restores the history entry. It registers the service worker after the first view is ready. Each feature receives the state and actions it needs. Controller callbacks are bound once at startup. Page renders replace the contents of the current view.

| Change | Start in | Responsibility |
| --- | --- | --- |
| History, dialogs or page selection | [app](../src/app/) | Router, modal dismissal, Back and Forward, active navigation and page rendering |
| Catalogue, book cards or shelf | [library](../src/library/) | Catalogue metadata, filters, batching, imports, per-book actions and collections |
| Reading a book | [reader](../src/reader/) | EPUB lifecycle, document sanitization, navigation, gestures, positions, search, appearance, speech and timer |
| Notes or vocabulary | [study](../src/study/) | Annotations, dictionary, translation, notebook, flashcards and Markdown export |
| Reading activity | [insights](../src/insights/) | Foreground clock, local-day accounting, history, streaks and goal editor |
| Preferences and installation | [settings](../src/settings/) | Defaults, restore limits, install prompt, offline library and backup controls |
| Saving and restoring data | [storage](../src/storage/) | IndexedDB, catalogue reconciliation, byte retrieval, ZIP validation and backup merging |
| Reusable controls | [shared](../src/shared/) | DOM helpers, icons, feedback, error handling and IDs |
| Visual design | [assets/styles](../assets/styles/) | Base elements, reading, study, responsive layout and bookshelf styles in HTML cascade order |

The EPUB files stay in [library](../library/) and their metadata lives in [catalogue.js](../src/library/catalogue.js). The [vendor](../vendor/) directory holds the browser distributions of JSZip and EPUB.js. The [icons](../icons/) directory preserves the paths in the web app manifest.

## State and ownership

- **Library data** lives in the object returned by `loadLibrary()`. Call `store.save()` after a persistent change. The metadata serializer is shared by normal saves and ZIP exports.
- **Open book state** belongs to the current reader session. It holds the selected record, EPUB.js book, rendition, first display promise, selection and return focus. The engine invalidates pending requests on close. Check that a request is still active after asynchronous work before updating the visible book.
- **Navigation** uses the current view and `history.state.leafReader`. Route book opens, jumps and dialogs through the router so browser Back returns to the correct location.
- **Feature state** stays with its controller. Examples include the shelf query and batch size, current speech utterance, timer and statistics period. Pure functions handle filtering, search, time calculations and backup validation.

## Compatibility

IndexedDB uses database `leaf-reader`, version 1, object store `data`.

| Key | Value |
| --- | --- |
| `meta` | Books, annotations, vocabulary, sessions and preferences |
| Imported book ID | Original EPUB bytes |
| `offline:<catalogue ID>` | Explicitly downloaded catalogue EPUB bytes |

The initial download index reads keys only. A transient one-book cache in `src/reader/reopen.js` is excluded from metadata and backups. The reader clears it when the document is hidden, when the source changes or when an offline copy is removed. The library also checks `removed_<catalogue ID>` in local storage to respect removed catalogue titles. Keep catalogue IDs stable across title and path changes. Reconciliation updates paths and categories while preserving edited titles and reading data.

A version 1 ZIP contains `leaf.json` and imported files under `books/`. Restore validates the archive before asking to merge, matches existing records by ID or hash, and remaps annotation and session references. Explicit offline copies can be downloaded again after a restore.

## Change and release workflow

1. Run `npm start` and open [the local reader](http://127.0.0.1:8080/). Set `PORT` to change the port. Restart the server after adding or moving files so it reloads the public file list.
2. Add feature code in its owning directory and import it through the existing entry point. Keep reusable calculations independent of the DOM. Add focused tests under [tests/unit](../tests/unit/) or [tests/integration](../tests/integration/), and use [tests/browser](../tests/browser/) for interactions.
3. Run `npm run sync:offline` after changing public code, styles, icons or worker logic. Commit the resulting `sw.js` with the change. Its generated header lists shell assets and uses their contents and the worker logic to name the cache. The worker preloads only one starter EPUB.
4. Run `npm test` and `npm run stage`. [site.cjs](../scripts/site.cjs) defines the files available to local browsers and the Pages artifact. The generated `_site/` directory is disposable. The staging check rejects an outdated offline header.
5. Review the pull request checks. The Pages workflow runs the complete suite and stages the site on a push to `main`.

For measurements, coverage and browser limitations see [validation](VALIDATION.md).
