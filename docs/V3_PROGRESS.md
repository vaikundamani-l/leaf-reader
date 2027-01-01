# Leaf Reader 3.0 development log

Work on `v3-react` from production `e82f8f1`. Keep 2.1 on main. Before continuing, read this file, inspect `git status -sb` and `git log -5 --oneline`, then resume the first unfinished item. Preserve uncommitted work. Append each verified milestone and the next step here before committing. Check the remote branch before pushing.

## 01 · Baseline

- Confirmed main matches GitHub and started a separate React branch. The working web app will live in apps/web. The existing tests, static build and Pages entry stay available.
- Retain the IndexedDB v1 schema, book IDs, serialized locations, vault and ZIP format. Test upgrades on an isolated local origin with disposable books. Do not point a preview at a live library.
- Plan to share the tested engines while replacing the UI in stages. Compare alternate EPUB engines against the Tamil guides, bookmarks and 3D gestures before choosing one.
- Next build a runnable TypeScript shell, connect the current library and import pipeline, then add reading and upgrade tests. Release only after parity, accessibility, device and offline checks.

## 02 · Shared runtime

- Split the 2.1 bootstrap into a shared controller runtime and the existing entry point. React can own rendering and file selection. Reading sessions, storage, vault and navigation stay single-instance.
- Refreshed the 2.1 offline manifest. Root core tests passed, including all 195 catalogue books, backup checks and module structure.
- Next wire the separate apps/web build to these controllers and verify the production bundle.

## 03 · React library alpha

- Built apps/web with React 19, strict TypeScript and Vite. The React shell owns navigation, responsive shelf and list views, featured books, reading goal, favorites, sorting, search, filters including format and the two-choice Import dropdown.
- Reused reader, web, vault, settings, notebook, insights and collections controllers. Engine dependencies and private records stay outside React. Build generates a static app with a content-versioned worker. No automatic production switch.
- Root browser suites passed after the runtime extraction. The TypeScript check and Vite build passed. Inspected the two-column mobile shelf and six-column desktop shelf. Fixed a mobile cover overlap and confirmed no page overflow at 320, 390, 500, 768 and 1440 px.
- Next exercise the React production app across an in-place upgrade under /leaf-reader/, offline, bookmarks, formats and private mode. Add reproducible test and run instructions.

## 04 · Upgrade and mobile tests

- Reused the format fixtures across both test suites. The new Playwright test serves the classic entry and the React build sequentially at one disposable /leaf-reader/ origin. It updates the installed worker, disconnects and reloads. Stored book count, ID, byte length, favorite, bookmark and exact EPUB position survived. The test seeded the current branch's classic entry.
- Confirmed Classic and RealBook switching, both themes, shelf widths, batch imports, Markdown tables, PDF search/zoom/bookmark, CBZ, MP3 and M4B playback, navigation, favorites, encrypted moves, private reading and lock on exit. Confirmed both Vite dev and the production build open the shelf.
- Removed two obsolete EPUB.js unload listeners from the 3.0 output only. Keep the explicit reader cleanup. The transformation checks the vendored code before applying. The new app passed the browser error audit.
- Next validate clean installs, the release build upgrade path and repeated navigation, and document how to run the alpha. No deployment yet.

## 05 · Released 2.1 compatibility

- Staged the exact main commit e82f8f1 in a disposable directory and ran the production browser test with LEAF_CLASSIC_DIR pointing at that _site directory. The new installed app reopened offline at the same position. Verified every byte of the imported test EPUB, the saved bookmark and favorite. The test also saves two local web articles, follows a link offline and returns to the first article.
- Next connect shelf search to saved passages and vocabulary, recheck private isolation, then validate a clean build and write the handoff.

## 06 · Saved passage search

- Shelf search now includes notes, highlights, bookmarks, words and definitions from books in the active filters. Opening a saved passage uses its exact EPUB location. No additional search database is written. The shelf resets its filters and query after a private transfer.
- The released 2.1 upgrade test located a bookmark by text, reopened the exact passage offline and confirmed the book and bookmark disappeared from ordinary results after an encrypted move.
- Next run the final clean install and regression checks and record remaining 3.0 work.
