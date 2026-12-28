import './style.css';
import { Camera } from './camera';
import { compose, confident, mainTree, toForestTree, type Part, type Tree } from './forest/compose';
import { Game } from './game';
import { DetectorCrashed, startDetector } from './ml/detector';
import type { Timing } from './ml/models';
import { registerServiceWorker, setForestEmpty, setTreeShown } from './pwa';
import { $, debug, setError, setStatus } from './ui/dom';
import { ForestPanel } from './ui/forest-panel';
import { setUpInfo } from './ui/info';
import { Overlay, renderParts } from './ui/overlay';
import { ScanView } from './ui/scan-view';

const HOLD_MS = 1000; // keep the last confident tree so the button doesn't flicker

type Detector = Awaited<ReturnType<typeof startDetector>>;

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
const game = new Game();
const held = new HeldTree();
const scanView = new ScanView();
const overlay = new Overlay(video);
const camera = new Camera(
  video,
  // a camera that works again must not clear another error
  (text, replaces) => {
    if (text || $('error').textContent === replaces) setError(text);
  },
  (broken) => ($('camera-broken').hidden = !broken),
);
$('camera-broken').querySelector('button')!.onclick = () => camera.retry();
let lastFrameAt = 0;

/** Loads OpenCV and the models; undefined after showing the error. */
async function startUp(): Promise<Detector | undefined> {
  setStatus('Lade Bilderkennung …');
  try {
    const detector = await startDetector();
    setStatus('');
    return detector;
  } catch (e) {
    setStatus('');
    setError((e as Error).message);
    return undefined;
  }
}

function connectUi(): void {
  const panel = new ForestPanel(game, () => setForestEmpty(!game.trees.length));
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

function showParts(parts: Part[], width: number, height: number, timing: Timing): void {
  const trees = compose(parts);
  const current = mainTree(trees, width, height);
  const now = performance.now();
  held.offer(current, now);
  const ready = held.get(now);
  const shown = ready ?? current;
  scanView.renderTree(shown && toForestTree(shown)); // show exactly what a tap would add
  scanView.setAdd(ready);
  setTreeShown(!!shown);
  overlay.draw(parts, current);
  if (debug) showDebug(parts, trees.length, timing, now);
}

function showDebug(parts: Part[], treeCount: number, timing: Timing, now: number): void {
  renderParts(parts);
  const fps = (1000 / (now - lastFrameAt)).toFixed(1);
  setStatus(`${fps} fps · ${parts.length} Teile · ${treeCount} Bäume · Erkennung ${timing.detectMs.toFixed(0)} ms · Klassifizierung ${timing.classifyMs.toFixed(0)} ms`);
  lastFrameAt = now;
}

async function runCameraLoop(detector: Detector): Promise<void> {
  lastFrameAt = performance.now();
  // shortcut: one frame at a time, no smoothing across frames; add voting per slot if the result flickers
  for (;;) {
    // requested before detecting: waiting after the result would round each cycle up to whole display frames
    const nextFrame = new Promise(requestAnimationFrame);
    if (video.videoWidth) {
      try {
        const bitmap = await createImageBitmap(video);
        const { width, height } = bitmap; // zero after the transfer to the worker
        const { parts, timing } = await detector.detect(bitmap);
        showParts(parts, width, height, timing);
      } catch (e) {
        if (e instanceof DetectorCrashed) return setError(e.message);
        console.error(e);
      }
    }
    await nextFrame;
  }
}

async function main(): Promise<void> {
  setUpInfo(); // first, so the help also opens while loading or without a camera
  void camera.start(); // independent of the detector
  const detector = await startUp();
  registerServiceWorker(); // only now, so the precache does not slow down the first load
  if (!detector) return;
  connectUi();
  await runCameraLoop(detector);
}

void main();
