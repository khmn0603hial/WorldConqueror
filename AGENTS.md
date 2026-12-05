# WorldConqueror project

- Canonical source repository: https://github.com/khmn0603hial/WorldConqueror
- Hosting target: GitHub Pages at https://khmn0603hial.github.io/WorldConqueror/
- Use this repository and GitHub Pages for publishing requests. Do not create a separate Sites/Firebase hosting project unless the user changes the destination.
- Production branch is `main`; work branches use `codex/`. Check current remote history before publishing, preserve unrelated changes, and do not force-push over existing history.
- `npm run build` creates the local build in `dist/`. `npm run build:pages` creates the Pages build in `dist-pages/` with the `/WorldConqueror/` base path. Keep the local launcher working.
- Before publication run `npm test`, the spatial validator with the project Python environment, and `npm run build:pages`. Check the deployment workflow and the live site before reporting deployment complete.
- Keep source data and the Historical Basemaps GPL-3.0 license. Do not commit dependencies, virtual environments, local logs, credentials, or browser test output.
- Read `ARCHITECTURE.md` and `DATA_SOURCES.md` before changing game data. Province construction now has a separate six-hour clock and economy outputs; combat, surrender, 3D and the general simulation clock remain deferred. Read CONSTRUCTION.md for the active rules.
- Country/capital counts and named city exceptions live in data/layout_rules.json and scripts/scenario_layout.py. Provinces can be 2/3/4/6/10. Sparse African/Soviet interiors merge within the same owner/core; capital and land-frontier states are protected. Preserve actual city coordinates, capital names and core links. Use actual counts in the UI.

## Default workflow: fast local changes

- The user explicitly prefers fast local changes, relevant checks only, and deployment later. This supersedes earlier automatic publication preferences. Do not push or deploy unless the user explicitly requests publication again.
- For text, CSS and small UI changes, inspect only relevant files, check formatting of changed files, build the local application when executable code changes, and verify the affected screen when needed. Do not run unrelated full browser suites, geography validators or frame benchmarks.
- For game calculations and persistence, run the affected engine/save tests and the local build. For geography/data edits, run the applicable spatial and migration checks. Run frame benchmarks only for rendering, camera, input-performance or cache changes, or a reported performance regression.
- Documentation-only changes need a focused diff review, not an application build or test suite. Reuse passing checks unless subsequent changes affect what they verified.
- When publication is explicitly requested, run the publication checks above and verify deployment. Until then, keep changes local and clearly report what was checked.

## Small, independent changes

- Authored runtime files under `src/` must be readable and at most 300 lines; shared types in `src/types/` at most 150. Do not compress code to satisfy the limit. Split by responsibility. Generated map JSON is exempt and must not be pasted into AI context.
- Read the file map in ARCHITECTURE.md, then only the relevant types/catalog and feature module. Use focused diffs. Avoid re-reading or rewriting unrelated source and generated data.
- Keep `src/engine/` pure: no DOM, localStorage, timers or renderer imports. `src/store/` connects engine calls, persistence and clock; `src/ui/` displays state; `src/render/` handles the map.
- Use the existing TypeScript/Vite/Canvas application. Do not migrate to React, Zustand or Three.js merely because an example mentions them.
- The latest user explicitly authorized river subdivisions, small-island simplification and historical strategic states. `scripts/upgrade_geography.py` upgrades the previous map once; do not rerun recursively. Preserve country geometry, cities and core ownership. Historical region masks are approximations. Refresh reviewed map/profile hashes deliberately after authorized changes.
- Do not rasterize the full map on pointer movement or construction ticks. Worker tiles, camera transforms and selection overlays have separate invalidation paths. Dispose stale ImageBitmaps and bound caches.
- Choose checks according to the fast local workflow above. Keep architecture and formatting constraints on changed files. When a frame benchmark is relevant, report p95/max and long frames, not just average FPS.

- Current UI uses a separate left construction rail and left binder; only province/city search is bottom-right. Never restore the old states/cities/construction tab strip or right dossier. Charts must use actual proportions and visible colors, with zero/tiny items outside; supply hubs use separate crate markers and keep the existing shared-slot accounting. Support X demolition and Shift maximum reservation. No double-click zoom.
- River repairs use scripts/repair_river_boundaries.py once on the reviewed pre-repair input. Run the read-only scripts/audit_river_boundaries.py after geographic changes. Preserve old IDs and validate migration against the explicit previous map fingerprint.

- Manual demolition is queued in the shared construction progress list (operation=demolish, targetId); remove the object and apply salvage only on completion. Keep older build saves compatible. Do not count demolition reservations as construction slots. Keep the draggable grey scroll rails and construction close button functional; closing the drawer must preserve jobs.

- The user authorized the 0.7.1 mainland-exclave repair and enlarging tiny provinces strictly on the same side of rivers. scripts/repair_map_topology.py accepts only its reviewed 0.7 input hash; never rerun recursively. Keep all original province IDs, city coordinates, owner/core identities and country borders. Verify data/topology-review.json, scripts/audit_map_topology.py and scripts/audit_river_boundaries.py after geographic edits. State counts now reflect actual repair results, not the original layout targets.

- 0.8 adds zoom-only minor settlements as public/minor-cities.json, merged by engine/settlements.ts; population is a catchment allocation to 1930 ownership totals including colonies, not individual town census data. Keep original major-city anchors. Initial industry counts live in data/nation-industry.ts. Odessa simplification retires 14 province IDs through explicit aliases; preserve factory/job saves with engine/construction/map-migration.ts and accepted previous map hashes. Do not rerun one-time geography scripts on their outputs.
