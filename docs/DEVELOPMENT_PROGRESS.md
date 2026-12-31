# RealBook 3D development log

## Resume here

Branch `feature/realbook-3d` starts at Leaf Reader 2.1 (`97b408d`). On a continuation, read this file, compare the current branch and remote history, inspect the worktree and run the checks for the most recent checkpoint. Preserve any uncommitted work. Commit each finished milestone with its verification results and next task here.

## 01 · Baseline and boundaries — complete

- Confirmed the deployed 2.1 base and a clean worktree. The production site collects only the runtime folders listed by `scripts/site.cjs`.
- Build an isolated interactive demo in `prototypes/realbook/`. Use original sample text and artwork. Keep the live EPUB engine, personal library, offline cache and default Classic reading path unchanged.
- The demo should work without a network, allow switching to a readable Classic view, and require no GPU in Classic. Use real geometry for the case, spine, page blocks and turning leaves. Support mobile and desktop controls.
- Next task is an illustrated sample edition, a geometry model and testable page state. Then connect the renderer and controls, validate the standalone build and record feedback before any production integration.
