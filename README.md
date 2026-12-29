<p align="center">
  <img alt="ASCII art of a forrest with a plus symbol" src="public/icon-192.png"><br>
  <a href="https://mischwald.spielplatz.dev">https://mischwald.spielplatz.dev</a>
</p>

# Mischwald scorer

A web app that counts the final score of a game of [Mischwald](https://lookout-spiele.de/) from the phone camera. It is a progressive web app (PWA): it runs entirely in the browser with no server, can be installed on a phone and works offline. You scan one tree after another, the app recognises each tree and the cards attached to it, and adds them up.

> [!IMPORTANT]
> There is are official iOS and Android Apps developed by [Digiced](https://digidiced.com/) which you can finde here: https://digidiced.com/forestshufflecounterapp/  

> [!NOTE]
> This App only supports the german game and the base version

**Status:** expansions are not supported yet. The app shows the tree closest to the centre of the camera picture and what is attached on each side. A tap on "Hinzufügen" adds a confidently detected tree to the forest (in memory). "Wald" opens the forest as a bottom panel with the points per tree and card and the total. There you also enter what the camera cannot see (cards in the cave, majorities against other players) or start a new game. Every card shows the first three letters of its tree symbol. A symbol the classifier is unsure about is marked red with a "?" to be checked; saving in the edit dialog clears the mark. Swiping a tree to the left reveals two buttons (always visible with a mouse): edit (correct species and symbols, add or remove attached cards) and remove. The round info button at the top right opens a German help dialog; its text is in `src/ui/info.html`. If the camera delivers no picture (seen in installed iOS apps), the app restarts the camera once, without reloading the page, and then shows a message with a button to try again.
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

## Install, offline use and updates

The app can be installed on a phone ("Als App installieren", shown while the forest is empty and no tree is detected): Android/Chrome opens the browser's prompt, iOS shows the steps for "Zum Home-Bildschirm".

After startup a service worker stores the whole build (about 53 MB) and shows "Offline bereit"; from then on the app works without a network. An installed app on iOS may not share Safari's storage, so open it once with internet.

A new deployment is detected at launch and when the app returns to the foreground. It downloads in the background; "Neue Version verfügbar" then appears while the forest is empty, and "Aktualisieren" reloads. The app never reloads by itself. The service worker exists only in the production build (`pnpm preview`), not in `pnpm dev`. `public/_headers` sends the COOP/COEP headers on Cloudflare.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | dev server with HTTPS on the LAN |
| `pnpm build` | type check and production build into `.cloudflare/output/v1/workers/default/assets/` |
| `pnpm test` | unit tests (vitest) |
| `pnpm cv:eval` | runs the detection on the fixture videos/photos and the labelled test frames, writes `eval-out/report.md` plus an image per fixture frame |
| `cd ml && uv run mwml --help` | ML training flow, see [ml/README.md](ml/README.md) |

`pnpm preview` (production build served locally) and `pnpm run deploy` are specific to the maintainer's Cloudflare Worker (`cloudflare.config.ts`); deploying uses the `cf` CLI. You don't need them to develop or host the app: any static HTTPS host can serve the build, as long as it sends the headers from `public/_headers`.

### Evaluation fixtures

`pnpm cv:eval` reads `resources/fixtures/`. Each fixture is a video (`.mp4`, `.mov`) or a photo (`.jpg`, `.png`), plus a JSON file with the same name listing the cards in it, one inner list per physical card:

```json
{ "cards": [["Steinmarder", "Braunbär"], ["Linde"]] }
```

Environment variables:
- `CV_EVAL_FPS`: frames per second sampled from videos (default 2).
- `CV_EVAL_SIDE`: longest side in px (default 1920).
- `CV_EVAL_MODELS`: model folder (default `public/models`).

Metrics: *card recall* is the share of expected cards with a detected part naming one of their species; each part counts for one card only, so three Feldhasen need three detections. *Attached/fr* is the number of halves per frame that `compose` puts on a tree. *False q/fr* counts detected parts per frame that name no expected species, or no species at all.

A second table scores the single parts against the labelme files in `resources/ml/real/test/frames` (a polygon per part, labelled `part/species/symbol`), per labelled part type. Detections and labels are matched one to one by overlap (IoU at least 0.5), ignoring the part type. *Recall* is the share of labels with a match, *false parts* counts unmatched detections under their detected type; that includes real cards that were left unlabelled, mostly ones cut off by the frame edge. *Type*, *species* and *symbol acc* are shares of the matched parts (saplings have no species or symbol). *Corner error* is the mean distance between corresponding corners as % of the label's diagonal. Species and symbol mix-ups are listed below the table with their frames and the confidence of each wrong result. Frames without a label file are ignored.

## Repository layout

```
docs/          game knowledge: rules, symbols, card anatomy, scoring model
cards/         card data, one JSON file per species, and its JSON schema
src/           the web app (Vite + TypeScript, no framework)
  assets/      icons
  ml/          onnxruntime-web: part detector + species/symbol classifiers, run in a web worker
  forest/      tree composition from detected parts
  score/       forest queries and the forest score
  cards/       card catalog (from cards/) and rules per card
  cv/          OpenCV loading and perspective warp
  ui/          current tree, forest panel, edit dialog, debug overlay
  main.ts      camera loop, sends frames to the worker;  game.ts: the forest and the user's answers
  pwa.ts       service worker, install button, update banner;  pwa-rules.ts: when they show
tests/         vitest unit tests
eval/          pnpm cv:eval
ml/            Python training pipeline (uv): synthetic data, labelling, training, ONNX export
resources/     gitignored: rule PDFs, card photos, fixtures, ML data
public/models/ trained ONNX models, loaded by the app
public/        also the app icons and _headers (response headers on Cloudflare)
```

## Licence notes

This is an unofficial fan project. It is not affiliated with, endorsed by or sponsored by Lookout Spiele. "Mischwald" is a name of its publisher and is used here only to say which game the app is for.

The game, its card art and its rulebooks belong to their publisher. They are not part of this repository: `resources/` is gitignored. The code and the trained models are licensed under [AGPL-3.0](LICENSE), because the ML training uses Ultralytics YOLO (AGPL-3.0).
