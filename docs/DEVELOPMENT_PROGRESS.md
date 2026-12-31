# RealBook 3D development log

## Resume here

Branch `feature/realbook-3d` starts at Leaf Reader 2.1 (`97b408d`). On a continuation, read this file, compare the current branch and remote history, inspect the worktree and run the checks for the most recent checkpoint. Preserve any uncommitted work. Commit each finished milestone with its verification results and next task here.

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
