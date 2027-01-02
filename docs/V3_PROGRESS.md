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

## 07 · Clean build and continuous checks

- The clean checkout installed locked dependencies and passed the React build, type check and offline browser suite. The exact released 2.1 upgrade path passed. The 3.0 output has 99 offline assets plus the scope URL. The other catalogue books load on demand. The default classic build remains unchanged on main.
- Added a read-only GitHub Actions workflow on pushes to v3-react. It checks shared modules and builds the React reader, then runs the offline upgrade suite in Chrome. The [initial run](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53170963329) passed.
- Checked a 390 × 844 Chromium viewport switching from The Art of Slowing Down in 3D to The Secret Garden in Classic, opening the Tamil Gita and Sattam Arivom, then repeating the first two opens. The React test passed without browser errors. One run of the older classic regression suite timed out loading the second EPUB in the RealBook check. The isolated rerun passed. Watch this transition in future runs.
- [Setup and test guide](../apps/web/README.md). React is still an alpha. No release merge or production deployment.

## Roadmap after 07

1. Migrate the collection manager to React. Preserve bulk choice, search, rename, assignment and removal. Test collection navigation with Back, persistence, keyboard and mobile. Use the existing collection operations and add coverage before removing the controller fallback.
2. Migrate Notebook, Vocabulary, Insights and Settings one at a time. Keep the public and private state boundary and the shared reading engines. Repeat both test suites at each milestone.
3. Benchmark EPUB alternatives on the large Tamil files, test accessibility and physical devices, then evaluate new reading features. Test real-device offline updates, backup compatibility and rollback before planning a release. Keep work on v3-react.

## 08a · Shared collection operations

- Reused the existing membership change calculation and extracted one bulk save with rollback for the classic and React interfaces. The core tests passed, including a failed multi-book save and a check that removing a group keeps every book and its reading metadata.
- Added collection restoration on ordinary shelf history entries and an optional React assignment callback to Book options. Next build the React list, editor and single-book assignment, then exercise the complete flow offline in Chromium.

## 08b · React Collections

- Moved the collection list, bulk editor and single-book assignment into React. Search by collection, title or author. Review transfers before a bulk move. Confirm deletion separately. Books still belong to at most one collection, so removing the last member dissolves the group.
- React's offline upgrade suite passed against the released 2.1 build. At 320 px the test selected the full library across batches of 40, narrowed results in Tamil and English and used keyboard controls. It checked Back, Forward, reload, duplicate names, reassignment, deletion, stale filters and the absence of a private title from the editor. Book bytes, favorite, bookmark and position matched the seed after deletion.
- Next check keyboard focus on save and deletion, rerun both suites and record the next migration step.

## 08c · Collection keyboard and visual checks

- After a save, clear the collection search and focus the saved card. After deletion, focus New collection. The offline suite covers rename from a filtered list and focus after deletion. Adjusted the selected-only indicator and placeholders for both themes.
- Inspected cards and the editor in light and dark Chromium layouts. The editor fit a 320 × 580 viewport. These are browser viewport checks. Physical phones and screen readers still need testing.
- The full root `npm test` suite passed, including large Tamil books, private transfers and page turns. The React type check, production build and exact 2.1 offline upgrade passed. [GitHub checks for the collection migration](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53173101584) passed. The branch remains an alpha. No production release or database change.

## Plan after 08

1. Migrate Notebook into React on `v3-react`. Read [the shared Notebook controller](../src/study/notebook.js) and the [React saved search](../apps/web/src/SavedMatches.tsx) first. Keep Vocabulary on its existing controller for this step.
2. Preserve search and filters, passage navigation, bookmark and note edits, highlight colors, deletion and filtered Markdown and JSON exports. Exercise a real saved passage across a 2.1 upgrade, reload and a private transfer. Verify that ordinary exports exclude private material. Run both test suites and record the checkpoint here.
3. Follow with separate Vocabulary, Insights and Settings migrations. Benchmark reading engines with Tamil EPUBs, check accessibility and physical devices, and rehearse offline updates, backup restoration and rollback before considering a release.

## 09a · React Notebook

- Migrated Notebook to React with ordinary-book ownership checks, filtered exports, passage jumps, multiline edits, highlight colors and deletion with rollback. Vocabulary remains on the classic controller. TypeScript passed.
- Next verify migration and private isolation offline, including downloaded export contents.

## 09b · Offline upgrade and privacy checks

- The full root suite passed. The React production build, TypeScript and offline browser suite passed with the separately staged 2.1 release. Verified the exact bookmark location at the original viewport, then tested note editing at 320 px, Tamil search, drafts across filtering, persisted colors and deletion.
- Checked downloaded Markdown and JSON before and after moving the Tamil book to Private Library. Both formats retained an ordinary Notes bookmark and excluded the private title and reflection. PDF page marks are reader-specific and cannot serve as a second Notebook entry.
- No storage migration or deployment. Mobile checks used Chromium emulation. Unsaved edits are local to the mounted Notebook.

## Plan after 09

1. Migrate Vocabulary to React on v3-react. Read src/study/notebook.js, src/study/markdown.js and apps/web/src/SavedMatches.tsx first. Preserve source filters, practice cards, review scheduling, deletion and filtered exports. Check older title-only entries and private transfers.
2. Repeat both suites and record the results. Continue with Insights and Settings separately. Keep main and production unchanged.

## 10a · Vocabulary sources and review dates

- Resolve words against the full ordinary shelf before any filter, including in shelf search. Never substitute a title for a missing ID. Resolve legacy title-only records only with a unique match. Standalone lookups remain available.
- Added optional review dates on the existing word record. Correct answers schedule local calendar intervals of 1, 3, 7, 14 and 30 days. Early practice keeps the original date. A miss returns the word to the current day.
- TypeScript and the study tests passed, including local date boundaries, ambiguity and save rollback. Next build the Vocabulary view and practice dialog and exercise them across an offline upgrade.

## 10b · React Vocabulary and practice

- Migrated Vocabulary to React. Search saved words, translations and notes, filter by source and review status, export all matches and practice beyond the first batch. Share the router's native dialog with Collections and the export control with Notebook. The classic UI still uses its original controller.
- The full classic regression suite passed. Against the staged 2.1 release, the React browser suite saved a dictionary result using a local response, loaded legacy records, upgraded offline, exercised the repeat queue, keyboard and history, and confirmed the two review dates survived a private transfer and restore. Search, exports and the practice deck excluded the private words.
- Next show the proposed date on the answer button, check mobile layout and review error handling, then run the final suite and record the handoff.

## 10c · Review feedback and verification

- Show the proposed next due date alongside Got it and distinguish same-session repeats. Checked the stored date against the preview. Simulated a stale shelf write in a disposable browser and verified that a rejected answer stays on the same word for retry.
- Root tests passed. The React study tests, type check, build and offline suite passed with the separately staged 2.1 release. The [migration CI run](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53229964283) passed. Inspected light and dark Chromium layouts and verified no horizontal overflow at 320, 390, 500, 701 and 880 px. Physical phones remain untested.
- [Setup and review rules](../apps/web/README.md). Review dates are optional per-word metadata. No new database, endpoint, dependency or production deployment. The 3.0 branch remains an alpha.

## Plan after 10

1. Migrate Reading Insights and daily goals to React on v3-react. Read src/insights/page.js, history.js, clock.js and time.js first. Reuse the existing calendar and session calculations. Keep Settings on its controller for this step.
2. Preserve streaks, total time, imported and completed counts, accessible 14-day, 8-week and 6-month reports and per-book navigation. Verify local day boundaries, empty history, goal updates in the sidebar, offline reload and exclusion of private sessions.
3. Repeat both suites and save progress. Continue with Settings separately. Leave main and production unchanged.

## 11a · Calendar and goal calculations

- Reused the recording clock, daily totals, streak and calendar windows. Ignore impossible dates and exclude omitted private IDs from React reports while retaining time recorded for ordinary removed books. Share the local midnight refresh across the sidebar and Vocabulary.
- Added goal validation, rollback and a hook for opening the React goal editor from the existing Settings controller. The classic editor remains its default.
- The type check and study tests passed. Ran the Insights tests in Asia/Kolkata, America/New_York and Pacific/Auckland. Next build the React report and editor and test them offline.

## 11b · React Insights and daily goals

- Replaced the React app's controller-rendered Insights view with daily progress, summary counts, selectable 14-day, 8-week and 6-month charts and tables, and a ranked list that reopens each book. The sidebar, Settings shortcut and Insights now use the same saved goal. The other Settings controls remain on the classic controller.
- The full root suite passed. The built React browser test against the staged 2.1 release passed offline. Verified chart keyboard movement, table values, validation, reload, per-book return focus, private transfer and restore, local day rollover after visibility changes and empty history.
- Next check failed saves in the browser, refine the short date labels and finish responsive and CI checks.

## 11c · Verification and accessibility

- Added a peak label and shortened weekly dates on small charts. Confirmed keyboard focus returns to the Settings goal button after saving. A simulated stale library write left the stored goal unchanged, focused the draft and allowed a successful retry.
- Both full test suites passed. The React suite included seven unit tests, TypeScript, a production build and an offline upgrade from a separately staged 2.1 release. Checked Chromium layouts from 320 to 1440 px with no horizontal overflow. Physical phone and screen reader checks remain open.
- The [Insights migration CI run](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53231597809) passed. See [the web README](../apps/web/README.md) for calendar and goal behavior. The alpha still uses the existing database and backup format. No production deployment.

## Plan after 11

1. Migrate Settings and backup controls to React on `v3-react`. Read [the Settings controller](../src/settings/page.js), [preferences](../src/settings/preferences.js), [backup operations](../src/storage/backup.js) and [the goal editor](../apps/web/src/GoalEditor.tsx) first. Preserve installation, appearance, daily goals, offline books, storage estimates, persistent storage and ZIP export and restore.
2. Check 2.1 backup compatibility, duplicate detection, invalid archive handling, private exclusion, mobile layout and offline reload. Run both suites, update this checkpoint and verify branch CI. Keep main and production unchanged.

## 12a · Backup and Settings operations

- Both interfaces can now share the installation prompt, appearance controls, storage requests and ZIP operations. Previewing a restore leaves the shelf untouched. A single IndexedDB transaction writes the new book files, metadata and shelf revision together. A failed restore leaves the live records unchanged.
- Match imports by ID or file hash and remap vocabulary along with notes and sessions. Reject conflicts with private IDs and check the shelf revision before downloading a backup. The ZIP manifest still uses version 1.
- The core suite and extended restore regression tests passed, including failed writes, cancellation, duplicate imports and private conflicts. Verified the staged 2.1 app sources and offline worker against main. Next build the React Settings screen and exercise it with real ZIP downloads offline.

## 12b · React Settings and backup review

- Replaced the React app’s Settings controller view with React controls for appearance, goals, offline books, installation, backup and browser storage. The classic UI keeps its original page and uses the same underlying operations.
- Review new imports, matching files, notes, words and sessions before merging. Choose whether to apply the backup’s preferences. Reuse the existing dialog for keyboard, Escape and browser history.
- TypeScript and the web build passed. The existing offline browser suite passed against the separately staged 2.1 release. Inspected light and dark Chromium layouts and checked widths from 320 to 1440 px. The [shared operations CI run](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53233840834) passed.
- Next exercise the ZIP download and restore path in a separate browser profile, confirm private data exclusion and repeat both suites.

## 12c · Offline restore and private isolation

- Both full suites passed. Exported a real 2.1 ZIP before the upgrade, then restored it in another browser profile offline. The book bytes, favorite, bookmark and position survived reload. Repeating the import produced no duplicates. Verified keeping local settings and applying the backup’s preferences.
- Checked Back, focus return, failed writes and retry, stale-tab export refusal, invalid ZIPs, missing files and offline catalogue filtering. The ordinary ZIP excluded the private book, notes and words. Restoring an old ZIP that referenced the private book was blocked.
- The [React migration checks](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53234163730) passed. [Settings and backup guide](../apps/web/README.md#settings-and-backups). Installation events and storage permissions were simulated in Chromium. Physical phones, screen readers and memory limits on very large restores still need testing. The database and ZIP format are unchanged. No production deployment.

## Plan after 12

1. Benchmark the existing EPUB engine on `v3-react`. Read [the benchmark](../scripts/benchmark.cjs), [engine](../src/reader/engine.js), [navigation](../src/reader/navigation.js) and [reopen cache](../src/reader/reopen.js). Use isolated profiles and the large Tamil EPUBs. Capture first open, repeat opens, navigation, reflow, memory where measurable and offline behavior for the React build and 2.1.
2. Compare improvements against those measurements. Preserve Tamil rendering, stable locations and bookmarks, Classic and RealBook gestures, private isolation and existing ZIP compatibility. Run both suites, save results and check branch CI. Keep main and production unchanged.

## 13a · Tamil EPUB baseline

- Added a repeatable benchmark for staged static builds. Each book uses a fresh Chromium profile on a loopback server. Measure first display and page index, two reopens, offline reload after Save offline, Next and a resize from 800 to 390 px. Collect post-GC JS and buffer sizes separately from live object URLs.
- Initial Chromium 158 run against 2.1 at e82f8f1 and React at c212fce preserved 495 and 564 pages. On React the illustrated Gita took 484 ms to show and 5,491 ms to finish indexing. After three closes both builds retained 69 URLs representing 69.4 MiB of blobs. The legal guide uses one long XHTML document and took 3,801 ms to show on React.
- Next release book-owned URLs on dispose, limit eager image decoding and measure indexing changes. Check navigation, private isolation, offline reopens and both full suites. Keep the reference builds separate for repeated comparisons.

## 13b · EPUB asset lifecycle and layout

- Defer raster illustrations until section serialization in supported multi-section EPUBs. Keep CSS and fonts available before layout and use the original loader for image-dependent stylesheets. Release the archive’s blob URLs and rewritten CSS URLs at close and after metadata extraction. The vendored library is unchanged.
- Removed the fixed 100 ms delay per section from EPUB.js location indexing. Its queue still yields between sections and uses the same 600-character spacing. Avoided expensive zero-width layout of hidden frames after profiling the Tamil guide. Kept the preferences object used by swipe controls when restoring a ZIP.
- Navigation, deferred-asset and restore tests passed. Early measurements confirmed that no tracked URLs remained after closing either book. Added real-browser assertions on illustration bytes and cleanup. The [baseline CI run](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53247172225) passed.
- Next finish the repeated measurements, run both full suites and record the results before handing off.

## 13c · Repeated comparisons and private reading

- [Measurements and reproduction steps](V3_EPUB_BENCHMARK.md) cover three rounds across the staged 2.1 release, the React baseline and the optimized build. The Gita’s median time to a complete index dropped from 5,456 to 1,180 ms. The legal guide opened in 1,682 ms compared with 3,624 ms. Its Next action took 62 ms compared with 51 ms. Both retained their page totals across reopens and offline reloads.
- Both books finished with zero tracked blob URLs after three closes. JS heap and buffer use stayed close to the previous React build. The isolated browser test opened an illustration offline, bookmarked the chapter, moved the book to Private Library, reopened the same bookmark and checked URL cleanup and ordinary storage after lock.
- [Engine update CI](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53247600923) passed. Next confirm both full suites with the new browser checks and save the handoff.

## 13d · Regression checks and handoff

- Both complete local suites passed, including Classic and RealBook gestures, offline 2.1 upgrade and ZIP restore, Tamil typography and private bookmark resume. The static site staged successfully. The [GitHub checks with the new private EPUB test](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53247910235) passed.
- Kept the existing renderer, database and archive format. Physical phone performance and mobile memory pressure remain unmeasured. The [benchmark report](V3_EPUB_BENCHMARK.md) includes raw timings, retained memory measurements and limitations. No production deployment.

## Plan after 13

1. Refine the Classic and RealBook reading experience on `v3-react`. Read [turn handling](../src/reader/turns.js), [curl rendering](../src/reader/leaf-curl.js), [printed page faces](../src/reader/leaf-print.js), [RealBook](../src/reader/realbook.js) and [the gesture suite](../tests/browser/realbook.cjs). Review moving pages at multiple drag distances and screen sizes before changing the visuals.
2. Preserve swipe-only page turns, finger tracking, cancellation, readable reverse-side text, automatic two-page RealBook layout, no forced landscape or book rotation, and reduced motion. Check Tamil rendering and page-turn latency alongside bookmarks and offline private reading. Repeat both suites, save milestones and verify branch CI. Keep main and production unchanged.

## 14a · Page print and visual baseline

- Compared Classic and RealBook on a mixed Tamil and English chapter in Chromium at 390 × 844 and 1060 × 670. Inspected 22%, 56% and 85% through the drag. The flat top and bottom edges, white reverse on ivory stock and weak folds at the edges of the screen stand out.
- A new browser regression reproduced broken Tamil graphemes and stretched illustrations on the reverse. Preserve grapheme boundaries in wrapped words and long runs, keep contained images in proportion, and skip hidden images. The print regression and full browser gesture test passed.
- Next refine the fold, lighting, release timing and interrupted turns. Repeat the visual checks and measure the Tamil guide before and after, then verify both full suites and branch CI. No changes to storage or deployment.

## 14b · Finger-driven curl and paper lighting

- Added a grip-dependent lift, bowed margins and a shadow that wraps around the free corners. The crease stays between the spine and the outer edge. The moving sheet shares RealBook’s ivory wash, responds to the lamp and uses a softer highlight in dark mode. Retained the existing texture limits after a higher-resolution trial increased capture time.
- Checked light forward and dark backward drags at three distances on both viewport sizes. Geometry tests passed for portrait, wide and short landscape layouts. The browser gesture suite and [print milestone CI](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53251272444) passed.
- Next handle interruptions during the drag and release, measure latency, test private offline turns and run the full regression suites.

## 14c · Release timing and cancellation

- A regression test reproduced a location change after a resize interrupted the release animation. The viewer and chapter now share the gesture lifetime. Resizing, hiding or closing clears the pending gesture, and a removed sheet can no longer commit navigation. Swipes during a settling turn cannot start a second turn.
- Release duration now follows the remaining distance and recent finger speed. Pausing clears the speed effect. The 48 px commitment threshold is unchanged. New duration tests, Classic and RealBook interruptions while held and after release, and the full gesture suite passed. [Curl milestone CI](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53251697285) passed.
- Next compare the two builds with the local turn benchmark, exercise private offline gestures and confirm both complete suites and final branch CI.

## 14d · Latency and offline private swipes

- [Measured 90 swipes](V3_TURN_BENCHMARK.md) on the Tamil legal guide across Phase 13, the initial curl and the revised renderer. Repeated clipping slowed the preview, so the renderer now shapes both margins once per frame. Compared with Phase 13, median preview increased from 38 to 39 ms in Classic and 35 to 40 ms in RealBook. Median release fell from 384 to 281 ms and 330 to 260 ms respectively.
- The offline React suite passed against a separately staged 2.1 release. In the illustrated Tamil book, an offline private drag exposed no book ID or reading location in browser history. Canceling detached and cleared the two displayed canvases, kept the bookmark and did not create a public record. [Gesture milestone CI](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53251911597) passed.
- The static site staged successfully. Next confirm the full root suite, inspect the final renders, check branch CI and record the Phase 15 handoff.

## 14e · Verification and handoff

- Both complete local test suites passed, including all seven React unit tests, the TypeScript check, offline upgrade from 2.1, ZIP restore, large Tamil books, private isolation and both gesture modes. The static build staged 295 files. [GitHub checks for the final renderer and private swipe test](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53252206835) passed.
- Reviewed the final forward and backward sheets at 22%, 56% and 85% of the viewport on 390 × 844 and 1060 × 670 Chromium layouts. Tested light and dark themes. Swipe-only gestures, reduced motion and automatic two-page RealBook remain available without forced landscape or book rotation.
- Private previews remain temporary. At chapter boundaries without adjacent laid-out text the sheet retains the existing faint front impression. Physical phone performance and screen reader behavior still need verification. No changes to the database, backups, main or production.

## Plan after 14

1. Continue on `v3-react` with an accessibility and responsive layout review. Start with keyboard navigation and focus restoration across the React shelf, mobile navigation, Import, dialogs and reader controls. Check accessible names, visible focus, text resizing, contrast and small touch targets. Test Classic and RealBook with reduced motion, large Tamil text and narrow screens.
2. Save verified fixes and regression tests at each milestone. Separate browser emulation from physical device and assistive technology checks. Preserve offline upgrades, private isolation, ZIP compatibility and existing reading positions. Repeat both full suites and verify branch CI. Keep main and production unchanged.

## 15a · Keyboard navigation and reader focus

- Added Skip to content, named navigation and main landmarks, focus on the current mobile destination, keyboard access to popovers and focus on the first new book after expanding the shelf. Named EPUB frames and the saved HTML input. Kept both Import choices unchanged.
- Fixed keyboard access to the RealBook tools, return focus after dialogs and a missing first page on early mode changes. Removed the tiny transition delay that kept newly revealed controls from accepting focus with reduced motion.
- The production build, gesture suite and new keyboard regression passed in local checks. Ran the keyboard regression in Chromium 158, Firefox 146 and WebKit 26. An automated accessibility scan found an unnamed frame in both reading modes before the changes and no remaining violations on the sampled views after labeling it. Physical devices and screen readers remain unverified.
- Phases 15 and 16 are proceeding together. Next check private lookup handling, Web Reader and offline safety, responsive layouts with large Tamil text, PDF resource use, recovery, both full suites and branch CI.

## 16a · Private reading and Web Reader review

- Private dictionary lookups now name the external service and wait for the reader to choose Look up definition. Translation names the destination and keeps private language choices off the ordinary shelf. Lookup requests omit credentials and referrers, avoid caching and abort on dialog close. Stale responses cannot update a different book.
- Reuse the private token for replacement history entries, clear the password form on dismissal and reset the bookmark tooltip on lock. Scoped Web Reader relay consent to the publisher when editing a URL. Reject oversized declared responses before streaming, keep the streamed byte limit, and restrict the app shell to local scripts.
- The private browser test held a mock request until lock and observed cancellation with no public record. The Web Reader and core suites passed. The first Phase 15 CI run found that a simulated DOM node lacked focus support. The lifecycle test now models focus and asserts return to the main landmark.
- Next verify the combined React build, large print and narrow layouts, PDF resource cleanup, storage recovery and the final suites.

## 15b · Mobile controls and Tamil large print

- Increased shelf targets to at least 40 CSS pixels on narrow or touch layouts. Fixed a shrinking navigation button in Firefox and WebKit. At 320 pixels the search field grew from 63 to 88 pixels. Inspected the shelf, appearance panel and reading modes. No horizontal overflow in the Chromium shelf check across 11 widths from 320 to 1440.
- The keyboard and layout test passed in Chromium, Firefox and WebKit. It checks large Tamil text at 24 pixels, one Classic page and two RealBook pages on a 320-pixel viewport. Sampled light and dark views passed automated axe checks. These checks do not replace screen reader or phone testing.
- The previous branch run exposed a conflict between EPUB.js chapter paths and a blanket ban on base URLs. Restricted base URLs to the same origin and made the upgrade test wait for RealBook layout to finish. Core checks and the offline browser suite against the original 2.1 build passed.
- Next check resource use on long PDFs, storage reconnection, offline cache boundaries, both complete suites and branch CI.

## 16b · Bounded PDF search and storage recovery

- Search now shows up to 50 matching pages per batch with Stop search, Previous results and Next results. Editing a query or closing the dialog invalidates pending results. Zoom, page changes and close release retired canvas buffers. The PDF canvas budget is four million pixels when the browser reports up to 4 GB of device memory and ten million otherwise.
- A closed or superseded IndexedDB connection is discarded so the next operation can reopen it without retrying a write. The service worker bypasses no-store and range requests and skips caching no-store responses.
- A generated 500-page text PDF passed the new offline Chromium test. The test simulated 4 GB of device memory, checked the pixel limit at 400% zoom, switched result groups, canceled a scan, replaced a query, opened the last page and checked released canvases. Two simulated IndexedDB lifecycle events each produced one new connection and preserved the import. This measures render limits and recovery, not total device memory or scanned PDF throughput.
- The core suite, multi-format browser test and static staging passed. [Mobile and accessibility CI](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53280066750) passed. Next finish both complete suites, large EPUB checks, branch CI and the Phase 17 handoff.

## 15c · RealBook controls on touch devices

- A WebKit touch test could open RealBook but could not reveal its tools from inside a chapter. A small isolated test reproduced WebKit blocking listeners in sandboxed frames. The reader now owns a named, keyboard-accessible control along the center spine. It exposes the toolbar state and accepts taps after a swipe without enabling chapter scripts.
- Pixel 7 and iPhone 15 browser profiles passed Import, Web Reader dismissal, Classic to RealBook, spine tap without a page turn, return to Classic and shelf exit. Ran the desktop keyboard and separate touch regression in Chromium 158, Firefox 146 and WebKit 26. The root Classic and RealBook gesture test passed. Screen readers, physical phones and WebKit interactions inside chapter text still require manual confirmation.
- [PDF and storage CI](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53280355919) passed. Two local Chromium benchmark rounds kept 495 and 564 locations for the illustrated Tamil Gita and legal guide through reopens and offline reload. Each close sample had zero tracked asset URLs. Ordinary archives can remain in the existing bounded reopen cache.
- Next confirm the final full suites and CI with the spine control, then continue to Phase 17 beta checks.

## 15 and 16 · Verification

- Both complete local suites passed after the spine fix. The root suite covered private lock and restore, Web Reader, all 195 catalogue books, large Tamil EPUBs and gesture regression. The web suite passed seven unit tests, TypeScript, the production build and browser checks including an offline upgrade from a separately staged 2.1 release and a 500-page PDF. Static staging produced 295 public files. [GitHub Actions for the combined changes](https://github.com/vaikundamani-l/leaf-reader/actions/runs/53281141982) passed.
- The keyboard and touch tests passed on three browser engines. Automated accessibility checks on the shelf, drawer, Notebook, Web Reader, Classic and RealBook reported no violations in the sampled light and dark states. This is an engineering review. Physical devices, assistive technology and an independent security review are outside these automated results.
- No changes to the database schema, vault format, 2.1 backup format, main or production.

## Resume here · Phase 17 beta checks

1. Read this log, check the branch and working tree, and continue on `v3-react`. Use a disposable origin and test books for beta validation. Rehearse installation, offline updates, recovery and rollback to a staged 2.1 copy. Verify progress and private isolation before and after restoring a public ZIP.
2. Check physical Android and iPhone devices, including TalkBack and VoiceOver, system text scaling, portrait and landscape, fullscreen return, and touch actions inside sandboxed chapters. In WebKit specifically check selection, link navigation and swipes that start on text. Confirm the spine button and page controls remain available. Include large scanned PDFs in device memory checks.
3. Record results and any blockers in this log. Rerun both suites and branch CI after fixes. Keep release and deployment for a separately approved Phase 18.
