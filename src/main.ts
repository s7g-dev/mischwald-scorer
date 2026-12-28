import './style.css';
import * as ort from 'onnxruntime-web/wasm';
import { startCamera } from './camera';
import { loadOpenCV } from './cv/opencv';
import { compose, confident, mainTree, toForestTree, type Part, type Tree } from './forest/compose';
import { Game } from './game';
import { detectParts, loadModels, type Timing } from './ml/models';
import { $, debug, setError, setStatus } from './ui/dom';
import { ForestPanel } from './ui/forest-panel';
import { Overlay, renderParts } from './ui/overlay';
import { ScanView } from './ui/scan-view';

// iOS WebKit cannot allocate the shared memory of multi-threaded wasm ("RangeError: Out of memory" in initWasm).
// iPadOS reports itself as a Mac with touch.
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
// if (ios) ort.env.wasm.numThreads = 1;

const HOLD_MS = 1000; // keep the last confident tree so the button doesn't flicker

type Detector = { cv: unknown; models: Awaited<ReturnType<typeof loadModels>> };

/** The last confident tree, held for HOLD_MS. */
class HeldTree {
  private tree?: Tree;
  private heldSince = 0;

  offer(tree: Tree | undefined, now: number): void {
    if (!tree || !confident(tree)) return;
    this.tree = tree;
    this.heldSince = now;
  }

  get(now: number): Tree | undefined {
    return now - this.heldSince < HOLD_MS ? this.tree : undefined;
  }
}

const video = $<HTMLVideoElement>('video');
const frame = document.createElement('canvas');
const frameContext = frame.getContext('2d', { willReadFrequently: true })!;
const game = new Game();
const held = new HeldTree();
const scanView = new ScanView();
const overlay = new Overlay(video);
let lastFrameAt = 0;

/** A model file from public/models, or undefined when it is missing (the dev server answers unknown paths with index.html). */
async function readModel(file: string): Promise<Uint8Array | undefined> {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${file}`);
  if (!r.ok || r.headers.get('content-type')?.includes('text/html')) return undefined;
  return new Uint8Array(await r.arrayBuffer());
}

/** Loads OpenCV and the models and starts the camera; undefined after showing the error. */
async function startUp(): Promise<Detector | undefined> {
  setStatus('Lade Bilderkennung …');
  try {
    const [cv, models] = await Promise.all([loadOpenCV(), loadModels(readModel), startCamera(video)]);
    setStatus('');
    return { cv, models };
  } catch (e) {
    setStatus('');
    setError((e as Error).message);
    return undefined;
  }
}

function connectUi(): void {
  const panel = new ForestPanel(game);
  panel.render();
  scanView.onAddTap(() => {
    addHeldTree();
    panel.render();
  });
}

function addHeldTree(): void {
  const tree = held.get(performance.now());
  if (tree && scanView.confirmAdd()) game.add(toForestTree(tree));
}

function drawFrame(): void {
  if (frame.width !== video.videoWidth) [frame.width, frame.height] = [video.videoWidth, video.videoHeight];
  frameContext.drawImage(video, 0, 0);
}

function showParts(parts: Part[], timing: Timing): void {
  const trees = compose(parts);
  const current = mainTree(trees, frame.width, frame.height);
  const now = performance.now();
  held.offer(current, now);
  const ready = held.get(now);
  scanView.renderTree(ready ?? current); // show the tree a tap would add
  scanView.setAdd(ready);
  overlay.draw(parts, current);
  if (debug) showDebug(parts, trees.length, timing, now);
}

function showDebug(parts: Part[], treeCount: number, timing: Timing, now: number): void {
  renderParts(parts);
  const fps = (1000 / (now - lastFrameAt)).toFixed(1);
  setStatus(`${fps} fps · ${parts.length} Teile · ${treeCount} Bäume · Erkennung ${timing.detectMs.toFixed(0)} ms · Klassifizierung ${timing.classifyMs.toFixed(0)} ms`);
  lastFrameAt = now;
}

async function runCameraLoop({ cv, models }: Detector): Promise<never> {
  lastFrameAt = performance.now();
  // shortcut: one frame at a time, no smoothing across frames; add voting per slot if the result flickers
  for (;;) {
    await new Promise(requestAnimationFrame);
    if (!video.videoWidth) continue;
    drawFrame();
    let detection: Awaited<ReturnType<typeof detectParts>>;
    try {
      detection = await detectParts(cv, models, frameContext.getImageData(0, 0, frame.width, frame.height));
    } catch (e) {
      console.error(e);
      continue;
    }
    showParts(detection.parts, detection.timing);
  }
}

async function main(): Promise<void> {
  const detector = await startUp();
  if (!detector) return;
  connectUi();
  await runCameraLoop(detector);
}

void main();
