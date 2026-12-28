# Notes for coding agents

Read `README.md` first, and `ml/README.md` for anything in `ml/`.

## Goal and scope
- A client-only, installable web app (PWA) that works offline: no server, no network calls at runtime. OpenCV and the onnxruntime wasm are bundled by Vite; the models are served from `public/models/`.
- The player scans **one tree at a time**: a tree card or sapling with the halves attached on top, bottom, left and right. The app adds trees to a forest list on an explicit tap, because two identical trees are allowed.
- **Detection and scoring are separate.** The detector and classifiers only report parts (tree, sapling, top, bottom, left, right), their corners, species and tree symbol. `src/forest/compose.ts` builds trees from parts. Scoring (`src/score/`) is its own module working on that structure. Never put scoring logic into the models or the detection code.
- Current focus: base game. Expansion cards are already in `cards/species/`, but neither trained nor scored yet.

## Sources of truth
- `cards/species/<slug>.json`: the card data, one file per species, checked against `cards/card.schema.json`. The app (`src/cards/data.ts`) and the ML pipeline (`ml/mischwald_ml/common.py`) both read it. Don't copy card data elsewhere.
- `src/cards/species/<slug>.ts`: what the app does with a card (`new Card(dataOf(slug), { rule, question? })`), with shared rule builders in `src/cards/rules.ts`. A card without this file is unsupported. `src/score/Forest.ts` has the counting queries, `src/score/score.ts` evaluates.
- Adding a card: write the JSON file, then the rule file; both are picked up by file name. Supporting an expansion card: add its rule file (the `scoring` block in its JSON describes it, see `docs/game/scoring.md`). A card that asks the user has a `question` in its rule file and `needs_user_input: true` in its JSON. `tests/cards.test.ts` checks the card count and which sets are supported.
- Part classes: `PARTS` in `ml/mischwald_ml/common.py` and `src/forest/compose.ts`, in the same order. Change both together.
- Model I/O: the app (`src/ml/models.ts`) must preprocess exactly like training. Detector: ultralytics letterbox to `imgsz` (grey 114 padding; shrinks with area averaging on purpose), RGB in [0, 1]. Classifiers: the part quad warped to `CLS_SIZE`×`CLS_SIZE` (224), RGB in [0, 1]. Class names come from `public/models/*.json`, written by `mwml train`.
- onnxruntime needs COOP/COEP headers to use threads: `vite.config.ts` sends them from the dev server, `public/_headers` from `pnpm preview` (`vite preview`) and on Cloudflare. Keep both in step.
- `pnpm preview` and `pnpm run deploy` are specific to the maintainer's Cloudflare Worker (`cloudflare.config.ts`). Never deploy without being asked.
- The service worker precaches the file types in the `globPatterns` of `vite.config.ts`. Add any new runtime file type there, or it is missing offline.

## Rules
- The base URL (`https://localhost:5173/`) must do the full job. No test-only query parameters or app hooks. `?debug=true` only adds visual output. Verify with tests, `pnpm cv:eval` or a fake camera (headless Chrome with `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=<file.mjpeg>`).
- Never commit `resources/` (copyrighted card art, user photos and videos) or `eval-out/`. They are gitignored. The models in `public/models/` are committed.
- Never train or export against the user's data and models (`resources/ml/`, `public/models/`) without being asked. For smoke tests, set `MISCHWALD_ML_DATA` and `MISCHWALD_ML_MODELS` to a scratch folder; `mwml train --yes` skips the confirmation only there.
- UI text is German. Code, comments and docs are English.
- Keep it small: no framework, no new dependency for a few lines, comments only for non-obvious reasons.
- Commit only when asked, on a branch, with semantic commit messages (`feat:`, `fix:`, `docs:`, ...).

## Checks before handing back
```sh
pnpm test && pnpm build
cd ml && uv run --group dev pytest -q tests     # when ml/ changed
pnpm cv:eval                                    # when detection changed; compare eval-out/report.md before/after
```
Report measured results with the commands' output, not expectations.
