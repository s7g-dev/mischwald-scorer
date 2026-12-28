# Mischwald scorer

A web app that counts the final score of a game of [Mischwald](https://lookout-spiele.de/) from the phone camera. It runs entirely in the browser, with no server: you scan one tree after another, the app recognises each tree and the cards attached to it, and adds them up.

**Supported language: German**

**Status:** expansions are not supported yet. The app shows the tree closest to the centre of the camera picture and what is attached on each side. A tap on "Hinzufügen" adds a confidently detected tree to the forest (in memory). "Wald" opens the forest as a bottom panel with the points per tree and card and the total. There you also enter what the camera cannot see (cards in the cave, majorities against other players) or start a new game. Every card shows the first three letters of its tree symbol. Swiping a tree to the left reveals two buttons (always visible with a mouse): edit (correct species and symbols, add or remove attached cards) and remove.
- Detection: ML models (a part detector and species/symbol classifiers) running in the browser with onnxruntime-web. They are trained with `ml/` and loaded from `public/models/`.
- `src/forest/compose.ts` builds the tree composition from the detected parts.
- `src/score/` scores the forest; each card's rule is in `src/cards/species/`.

## Quick start

Requires Node 24 and pnpm.

```sh
pnpm install
pnpm dev               # https://localhost:5173 (self-signed certificate: accept it once)
```

The app needs trained models in `public/models/` (`detector.onnx`, `species.onnx`, `symbol.onnx` and their `.json`). They are in git; retrain them with [ml/README.md](ml/README.md). Without them the app shows a message.

- Open `https://localhost:5173/`. The app asks for the camera and starts detecting by itself.
- `https://localhost:5173/?debug=true` also draws every detected part with its species, lists the scores, and shows fps and timings.
- **On a phone**: use the LAN address that `pnpm dev` prints (e.g. `https://192.168.1.93:5173/`). The camera needs HTTPS, which the dev server provides.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | dev server with HTTPS on the LAN |
| `pnpm build` | type check and production build into `dist/` |
| `pnpm test` | unit tests (vitest); photo tests are skipped when `resources/` is missing |
| `pnpm cv:eval` | runs the detection on the fixture videos/photos and writes `eval-out/report.md` plus an image per frame (ML models if present, else the OCR baseline) |
| `cd ml && uv run mwml --help` | ML training flow, see [ml/README.md](ml/README.md) |

### Evaluation fixtures

`pnpm cv:eval` reads `resources/fixtures/`. Each fixture is a video (`.mp4`, `.mov`) or a photo (`.jpg`, `.png`), plus a JSON file with the same name listing the cards in it, one inner list per physical card:

```json
{ "cards": [["Steinmarder", "Braunbär"], ["Linde"]] }
```

Environment variables:
- `CV_EVAL_FPS`: frames per second sampled from videos (default 2).
- `CV_EVAL_SIDE`: longest side in px (default 1920).
- `CV_EVAL_PIPELINE`: `ml` (default when `public/models/detector.onnx` exists) or `ocr`.
- `CV_EVAL_MODELS`: model folder (default `public/models`).
- `CV_EVAL_OCR=0`: OCR baseline with detection only.

Metrics: *card recall* is the share of expected cards with a detected part naming one of their species; each part counts for one card only, so three Feldhasen need three detections. *Attached/fr* is the number of halves per frame that `compose` puts on a tree (ml pipeline only). *False q/fr* counts detected parts per frame that name no expected species, or no species at all.

## Repository layout

```
docs/          game knowledge: rules, symbols, card anatomy, scoring model
cards/         card data, one JSON file per species, and its JSON schema
src/           the web app (Vite + TypeScript, no framework)
  assets/      icons
  ml/          onnxruntime-web: part detector + species/symbol classifiers, run in a web worker
  forest/      tree composition from detected parts
  score/       forest queries and the forest score
  cards/       card catalog (from cards/), rules per card and fuzzy name matching
  cv/          OpenCV loading, warping; outline detection (OCR baseline)
  ocr/, identify.ts, tracker.ts   OCR baseline, used by pnpm cv:eval
  ui/          current tree, forest panel, edit dialog, debug overlay
  main.ts      camera loop, sends frames to the worker;  game.ts: the forest and the user's answers
tests/         vitest unit tests
eval/          pnpm cv:eval
ml/            Python training pipeline (uv): synthetic data, labelling, training, ONNX export
resources/     gitignored: rule PDFs, card photos, fixtures, ML data
public/models/ trained ONNX models, loaded by the app
```

## Licence notes

The game, its card art and its rules belong to their publisher. They are not part of this repository: `resources/` is gitignored. The code and the trained models are licensed under [AGPL-3.0](LICENSE), because the ML training uses Ultralytics YOLO (AGPL-3.0).
