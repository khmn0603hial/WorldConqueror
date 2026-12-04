# WorldConqueror project

- Canonical source repository: https://github.com/khmn0603hial/WorldConqueror
- Hosting target: GitHub Pages at https://khmn0603hial.github.io/WorldConqueror/
- Use this repository and GitHub Pages for publishing requests. Do not create a separate Sites/Firebase hosting project unless the user changes the destination.
- Production branch is `main`; work branches use `codex/`. Check current remote history before publishing, preserve unrelated changes, and do not force-push over existing history.
- `npm run build` creates the local build in `dist/`. `npm run build:pages` creates the Pages build in `dist-pages/` with the `/WorldConqueror/` base path. Keep the local launcher working.
- Before publication run `npm test`, the spatial validator with the project Python environment, and `npm run build:pages`. Check the deployment workflow and the live site before reporting deployment complete.
- Keep source data and the Historical Basemaps GPL-3.0 license. Do not commit dependencies, virtual environments, local logs, credentials, or browser test output.
- Read `ARCHITECTURE.md` and `DATA_SOURCES.md` before changing game data. The initial stage has no time progression, combat, economy, or surrender computation.
- Province counts are three for configured reduced regions and ten elsewhere. Use actual counts in the UI and preserve city/core references when regenerating the map.
