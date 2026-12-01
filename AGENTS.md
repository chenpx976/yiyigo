# Repository Guidelines

## Package Manager
- Node.js >=22.12.0, npm and `package-lock.json`; no Bun requirement.
- Commands live in `package.json`: `npm run check`, `npm run test:browser`, `npm run test:pixi`, `npm run test:pwa`.
- Run a focused test with `node --import tsx --test tests/<name>.test.ts`; project typecheck is `npm run typecheck`.
- Strict TypeScript settings and roots live in `tsconfig.json`. No linter or formatter is configured.

## Architecture
- `index.html` loads `src/main.ts`, which owns game/review state, persistence, SGF loading and bot scheduling. Game mutations stay in the controller.
- `src/engine.ts` owns rules, captures, undo and SGF; `position.ts` handles local descriptions and heuristic bot evaluation; `bot.worker.ts` computes replies.
- `src/pixi/board-view.ts` owns accessible DOM interaction, analysis caches and scheduling; `pixi-board-renderer.ts` owns the Pixi WebGL scene and GPU resources.
- `surface-model.ts`, `connection-envelope.ts` and `pixi/pixi-surface-mesh.ts` supply transition records, fixed geometry and cached unified meshes.
- Keep rule candidates, display selection, animation state and geometry separate. Influence has independent calculation and transition modules.
- Three/Babylon backends and their review pages have been removed. `tests/reference/` is a CPU regression oracle, not a rendering backend.
- `DESIGN.md` governs visual requirements; `CONNECTIONS.md` describes current geometry and state. Historical QA does not override them.

## Key Conventions
- Board indices are row-major (`y * n + x`); `0` is empty, colors are `1 | 2`, and `null` is pass. Rejected moves must not mutate state.
- Potential links never merge real groups or share liberties. Display suppression must preserve tactical strength. Influence is neither territory nor win probability.
- Preserve `reset / retarget / sample`; retarget from displayed state. Reuse unchanged-board analysis and GPU resources.
- Preserve the 1.5M-pixel / 1.5-DPR budget and 30-FPS transition cap. No continuous decorative animation; clean retired records at deadlines and pause hidden/offscreen boards.
- Preserve fixed stone silhouettes and tangent connection roots; deform connecting material. Avoid duplicate-edge swelling, false nodes, sideways detours and fixed gaps.
- Bot request IDs/termination and record-loading generations discard stale async results. Surface recoverable failures through UI status.
- Preserve relative Vite base, `import.meta.env.BASE_URL` assets and `new URL("./bot.worker.ts", import.meta.url)` for subpath hosting. Runtime assets stay local.
- Preserve `public/games/` attribution/licensing and independent expected outcomes in `public/qi-mai/manifest.json`.

## Testing & QA
- Node tests use `node:test` through tsx. Browser tests use isolated Playwright contexts and temporary local servers; `npm run check` excludes them.
- Protect legal replay/capture/undo, independent liberties, display versus tactical state, fixed geometry, symmetric connections, rapid reversals and cleanup.
- For visuals, inspect the main game and `browser/pixi-fixture.html`, including real games, dense corpus cases and rapid interactions.
- Save actual screenshots in `artifacts/` and record fresh results/limitations at the top of `TESTING.md`. CPU geometry and GPU pixel comparisons alone do not establish visual quality.
- `dev/` contains renderer-independent atlas and transition fixtures. `dist/` is generated; `.openai/hosting.json` is historical and unused by Pages publishing.

## Publishing
- `README.md` and `scripts/deploy-pages.mjs` define Pages deployment. Publishing requires clean `main`, HEAD matching remote `main`, GitHub origin and configured Git identity.
- Deploy only when authorized; the script pushes generated `dist/` through an isolated temporary checkout to `gh-pages` without force-pushing.

## Commit Attribution
- AI-authored commits must include `Co-Authored-By: Codex <noreply@openai.com>` (or the authoring agent’s own attribution).
