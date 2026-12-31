# RealBook 3D

An offline prototype for reviewing the feel of a book in Leaf Reader. It includes one original 16-page field journal, *The Quiet Wild*. It starts on the cover. The production app, EPUB files, annotations, bookmarks and offline cache are unchanged.

## Try it

Run `npm run prototype` from the repository root. Open `dist/RealBook-3D.html` in a browser with JavaScript enabled. This file contains all code and artwork. It makes no network requests. Use a regular browser if your file preview blocks scripts.

- On a phone, tap **RealBook 3D** or open the cover to enter landscape fullscreen. If the browser blocks rotation, the reader turns sideways within the available display. Turn your phone to read. The browser may keep its own controls visible. Use the green exit button to leave landscape or switch to **Classic** to return to text at the same chapter.
- Drag horizontally to inspect the spine or back. Drag vertically to tilt. Use **Open book** or tap the cover.
- Drag a corner toward the other page. Let go early to cancel or flick to finish. Tap either page or press an arrow key to turn. Select the page numbers for chapters.
- Pinch or scroll to zoom. Drag an enlarged spread to pan. Use **Rotate** to inspect the open book. Select it again to return to reading.
- Switch to **Classic** for selectable, resizable text. The two modes share a chapter. Settings offers different paper, desk and cloth colors, lighting, movement speed and optional page sounds.
- Use **R** to reset the view, **C** to close the cover and **+** or **−** to resize.

WebGL 2 is required for the 3D view. Classic opens automatically when rendering is unavailable. Reduced motion overrides the animation setting. The prototype saves the chapter and preferences under `leaf-prototype:quiet-wild:v1` when the browser allows storage. File storage can vary by browser. Camera position, lighting and zoom are session controls.

## Verify changes

Run `npm run test:realbook` for geometry, turn thresholds and saved-state checks. Run `npm run test:realbook:browser` with Chrome and Node 22 or later for the offline build, navigation and fallback. The browser test checks the 3D view when WebGL 2 is available. Both commands also run in `npm test`.

For local module development, serve only this directory with `python3 -m http.server 8788 --bind 127.0.0.1 --directory prototypes/realbook` from the root. Production staging excludes this prototype and its generated file.

## Before integration

Check page readability, drag response, power use and frame pacing on physical phones. This sample uses fixed pages. Live EPUB support will require a layout and reading-position adapter, a per-book opt-in, and tests for highlights, bookmarks and reflow. Keep Classic available throughout. See [the development log](../../docs/DEVELOPMENT_PROGRESS.md) for the last verified milestone.
