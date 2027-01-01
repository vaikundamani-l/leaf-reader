# RealBook 3D development log

## Resume here

PR #21 shipped in `ef6fe8e`. The printed paper curl and orientation work continues on `feature/finger-page-curl`. See the latest numbered entry below. On a continuation, read this file, compare the current branch and remote history, inspect the worktree and run the checks for the most recent checkpoint. Preserve any uncommitted work. Commit each finished milestone with its verification results and next task here.

## 01 · Baseline and boundaries — complete

- Confirmed the deployed 2.1 base and a clean worktree. The production site collects only the runtime folders listed by `scripts/site.cjs`.
- Build an isolated interactive demo in `prototypes/realbook/`. Use original sample text and artwork. Keep the live EPUB engine, personal library, offline cache and default Classic reading path unchanged.
- The demo should work without a network, allow switching to a readable Classic view, and require no GPU in Classic. Use real geometry for the case, spine, page blocks and turning leaves. Support mobile and desktop controls.
- Next task is an illustrated sample edition, a geometry model and testable page state. Then connect the renderer and controls, validate the standalone build and record feedback before any production integration.

## 02 · Edition and geometry — complete

- Added eight original illustrated spreads, procedural cover and spine plates, bounded demo preferences, hinge geometry, perspective projection and a corner-dependent curl mesh.
- Verified with `node tests/unit/realbook.mjs` and `node --check prototypes/realbook/print.mjs`. The first mesh test caught stretching during turns. Integrating the page curvature in the moving tangent frame fixed it.
- Next task is to render the model and bind pointer controls. Source files are under `prototypes/realbook/`. Run this prototype independently of the production site.

## 03 · WebGL renderer — complete

- Built the WebGL 2 renderer, textured hard covers and spine, page edges, directional lighting, table shadows, ribbon and two-sided turning sheet. Only visible textures are retained.
- Checked the closed, open and mid-turn render in Chromium with software WebGL. Corrected the projection distance after the first render and increased the clearance for the ribbon. The geometry tests still pass.
- Next task is the interface, gestures, Classic view, settings and recovery when WebGL is unavailable. The interactive prototype will be separate from the live reader.

## 04 · Interactive reader — complete

- Connected pointer rotation, tap and drag turns in both directions, zoom and pan, keyboard controls, chapter selection, settings, Classic text, local preferences and a WebGL fallback. Page sounds are off by default. System reduced motion takes priority.
- Ran the module UI through a local server in Chromium. Checked the cover, opening action and first spread visually and ran the JavaScript syntax check.
- Next task is to finish the one-file build, test on simulated touch screens, test recovery and confirm the production site and regression suite remain unaffected.

## 05 · Offline review build and verification — complete

- Run `npm run prototype` and open `dist/RealBook-3D.html` in a browser. See `prototypes/realbook/README.md` for controls and limitations. The prototype uses the original 16-page sample only. Production 2.1 is unchanged.
- Fixed sheet intersections near unequal stacks, shadow movement and camera clearance. Added a regression check across 101 positions per turn. Addressed a missing first tap on Open after a rapid touch rotation and tested pointer-only activation.
- Checked offline loading, cover rotation, page curl, cancellation, keyboard navigation, settings, chapter restoration, mode changes, WebGL context loss and fallback in Chromium. Used emulated phone viewports including 320, 390 and 844 pixels wide. Physical Android and iOS performance remain unverified.
- Ran `npm run stage` (254 public files, prototype and dist excluded) and `npm test`. The first run found a pre-existing test race when the large EPUB replaces its frame body. Guarded the missing body in the poll, preserved the original assertion and passed the full rerun. Reran the focused geometry, browser and touch tests after final adjustments.
- Resume at review of the prototype and device feedback. For integration, first establish a mapping between EPUB locations and rendered sheets, then test chapter transitions, selection, highlights and bookmarks with Classic as the default. Keep the prototype branch separate from release until reviewed.

## 06 · Touch and reduced motion — complete

- Final offline verification exposed a touch interaction specific to instant opening. The browser could deliver the follow-up click to the chapter chooser after the cover disappeared. Native activation now gets priority and a short fallback handles suppressed clicks after a rotation.
- Verified normal and pointer-only activation, pinch zoom, reset, last-page boundaries, Classic resume and mobile rotation on the revised standalone file. Added a browser regression test for reduced-motion touch input. The full GitHub suite passed checkpoint 05. See draft PR #19 for the checks on this update.
- Resume with device review of the offline build. No production integration or release has taken place.

## 07 · Mobile fullscreen landscape — complete

- Selecting RealBook 3D or opening its cover on a phone requests fullscreen and a landscape orientation lock from that gesture. Side controls leave the full viewport height available to the book. When the browser refuses, the reader rotates inside a portrait viewport and translates touch input into book coordinates.
- Returning to Classic releases the orientation lock and exits fullscreen opened by the reader. The green exit control leaves landscape while keeping 3D. Existing desktop controls and production 2.1 remain unchanged.
- Passed the geometry and browser tests, including rotated swipes and chapter persistence. Checked the offline HTML in Chromium with touch emulation at 390 × 844, 844 × 390 and 568 × 320, native fullscreen, a simulated successful lock and denied permissions. Production staging still contains 254 files. Physical phone testing remains open.
- Resume from draft PR #19 on feature/realbook-3d. The next review is physical phone usability, followed by EPUB integration planning.

## 08 · Production EPUB integration — implemented

- The release uses one front-facing page from the live EPUB. Removed the standalone scene, desk, orbit, cover model and prototype build. The earlier experiment remains in Git history at `2e98603`. The earlier prototype instructions above are historical.
- Added per-book RealBook mode to the toolbar and Appearance. Tap the center to show or hide controls. Edge taps, swipes, keyboard turns, bookmarks and selectable text share the existing EPUB session. Classic remains the default.
- Phones request fullscreen and landscape from a user gesture. If denied, use the actual available viewport. The live frame remains upright so EPUB column positions and selection coordinates stay accurate.
- Verified the browser-snapshot page curl and corrected a clipped frame, a CFI reflow issue and a missed tap after a swipe. Local Chromium checks passed for fullscreen, portrait and landscape, turning in an EPUB, saved mode, bookmarks, motion preferences, continuous scroll restoration and offline reopening. Physical devices remain untested.
- Release checklist for PR #19 is staging, full regression, merge of the verified head and GitHub Pages deployment. After merge, use main as the baseline for future changes.

## 09 · Mobile selection timing and release checks

- The full local suite passed. GitHub's first run reached text selection before the EPUB document was ready after a percentage jump and search. The test now waits for the route to return and validates a real selection in the loaded frame. The toolbar assertions remain in place.
- Limited RealBook resize observation to its active mode. Classic uses its original resize behavior. Regenerated the offline cache and verified production staging. See the latest PR #19 check and the main branch deploy run for release status.

## 10 · Automatic facing pages and reading position

- RealBook uses paginated two-page spreads on entry and reopen, including below 800 px. Classic retains its layout preference and threshold.
- Corrected position drift on a round trip through Classic and when reopening on a column break. The browser check passed at 640 × 320 with large print, two visible text columns, a bookmark, close and reopen, and a backward swipe with reduced motion.
- Next restore the open-book visual treatment over live EPUB text, then verify production staging, regression and deployment.

## 11 · Full-screen book finish

- Restored the curved binding, textured paper, directional light, ribbon and changing page stacks over the selectable EPUB. Reading progress sets the depth of each stack. The front view has no surrounding desk or manual camera controls.
- In 3D, Appearance now remembers the cover color and reading light for each book. A short section may end with a blank facing page. Classic is unchanged.
- Verified Chromium at 844 × 390, 390 × 844 and 1100 × 750, including a page turn, changing cover and lamp, resizing the viewport and reopening offline. Fixed the center seam and encoded the inline grain texture. Structure tests and production staging passed with 257 files. Physical phone testing remains open.
- For release status check the facing-page pull request, the main branch and its GitHub Pages job.

## 12 · Entering 3D from continuous scroll

- Testing with fullscreen and landscape requests denied exposed a one-page layout when entering RealBook from continuous scroll. Reapply the spread after epub.js switches from vertical to horizontal flow. Keep the usual pre-resize order when staying in paginated mode.
- Verified the two-column layout and restoration of both Classic automatic layout and continuous scroll at 700 × 350. Added the scroll round trip to the 640 × 320 browser test and passed it locally. See PR #20 for the final regression check.

## 13 · Swipe-driven page motion and visible paper edges

- Starting from PR #20, Classic slides the outgoing sheet over the next page without tilting the reader. RealBook retains the curl and exposes more of the stacked pages at both sides. Its full-screen binding stays fixed during the gesture.
- Edge taps stay on the current page. A center tap in RealBook toggles tools. Both modes preview one-finger movement after 12 px and turn on release at 48 px. Short drags, cancellations and multitouch keep the page. Explicit buttons and keys navigate immediately.
- Verified actual drags and slowed animation frames in touch emulation at 844 × 390. The 640 × 320 regression covers both modes, selection of large print, multi-touch, bookmarks and restoring position. The large Tamil test now waits for the page slide to finish before locating the next touch target. Both browser tests passed locally.
- Check the pull request from feature/swipe-page-finish and the main deployment for release status. Physical phone testing remains open.

## 14 · Respect the phone orientation

- Removed the landscape lock and unlock calls. RealBook still requests fullscreen and adapts to the current viewport.
- The mobile browser test passed with a monitored orientation API and no lock calls on entry or reopen. Continue with a finger-driven paper curl in Classic and RealBook.

## 15 · Finger-driven paper with printed backs

- Classic pages and RealBook now default to Paper curl. A deliberate one-finger swipe lifts the sheet. The edge tracks the grip, ink compresses around the fold and a short pull settles back. The binding stays underneath. Buttons, keys and reduced motion skip the animation. Page slide, Fade and Instant remain available.
- Read the visible and neighboring columns from the sanitized EPUB into temporary canvases. The reverse shows adjacent print plus faint mirrored ink. At an unloaded section boundary only the mirrored ink is available. Dispose of the canvases on navigation, cancellation, resize, hiding or closing. No additional URLs or stored pages are needed.
- A 390 × 844 test revealed that a larger type preset could add a column without expanding the iframe. The preview showed that column but both swiping and Next skipped it. Refresh the paginated width after typography changes and check the first swipe and return trip in portrait.
- Local geometry tests, production staging (259 files), the full regression suite and the expanded phone browser test passed during development. Inspected forward and backward turns at 390 × 844 and held turns at 844 × 390. The browser regression also covers 640 × 320, tap safety, interrupted swipes, actual ink during a drag, two-page layout, bookmarks, reopening and reduced motion.
- Check the pull request for this branch and its main deployment for final release status. Physical device testing remains open.

## 16 · Private Library

- Use Private Library on My library or Move to Private Library in Book options. An encrypted index holds progress, vocabulary, sessions and annotations. Individual EPUBs are encrypted separately. Moves use an IndexedDB transaction with revision checks. The regular backup excludes the private shelf.
- The phone and desktop interface locks when leaving the reader or hiding the page. Private routes only place temporary tokens in history.
- Verified the unlock, incorrect password, reload, bookmark, background lock, public history isolation and restore paths in Chromium. Next integrate linked web stories on feature/web-and-private-library and verify the full suite before release.

## 17 · Web Reader and private web books

- Added direct public HTTPS import, optional site-specific Jina Reader fallback, local HTML import, article and Explore chapters, linked story navigation and return to the previous EPUB position. Article text, safe links and bounded illustrations become a locally saved EPUB. No site HTML is executed.
- Tested the supplied Tamil story on a phone-sized Chromium viewport. The relay returned the story, all nine illustrations loaded, the 1000 Coins link opened a second book with seven illustrations and Back restored Explore. Adjusted Tamil heading typography and removed footer links.
- Verified the regular backup omits a private web story, its file, source URL and vocabulary. Checked that a stale tab cannot rewrite ordinary metadata after a move. The encrypted copy reopened with its Tamil text. Normal restore now detects matching private book IDs.
- Local browser and regression checks passed during development. Production staging includes 265 files. Check the feature/web-and-private-library pull request and the main branch deployment for final release status. Physical device verification remains open.

## 18 · Universal import and dedicated readers

- Added Choose files and Web Reader to Import books. Kept the direct Web Reader shortcut and drag-and-drop. TXT, Markdown and saved HTML become local EPUBs. Select companion images together or opt into downloading linked images.
- Added zoomable PDF and CBZ readers with page navigation, saved position and bookmarks. PDF search reads the text layer. Manga mode reverses the page gesture and controls. Added MP3 and M4B playback, seeking, speed, resume and sleep controls.
- Integrated native files and converted EPUBs with the regular backup, private shelf and offline worker. Block missing-file and oversized ZIP exports that would fail on restore. Added pinned, locally staged PDF.js and Marked dependencies.
- Exercised imports, PDF text search, bookmarks, Tamil text, Markdown, HTML filtering, right-to-left swipes, audio decoding and backup restore in Chromium. Checked disconnected reopening, timer expiry and private M4B playback and lock in a phone-sized viewport. Physical device testing remains open.
- Fixed early cleanup of EPUB.js stylesheet resources during a Tamil EPUB import. Fresh production staging included 293 files and 97 offline shell entries. See the feature/universal-import pull request and Pages run for full test and deployment results.
