import './style.css';
import * as ort from 'onnxruntime-web/wasm';
import { startCamera } from './camera';
import { loadOpenCV } from './cv/opencv';
import { compose, mainTree } from './forest/compose';
import { detectParts, loadModels, type Timing } from './ml/models';
import { debug, drawParts, renderParts, renderTree, setError, setStatus } from './ui';

// iOS WebKit cannot allocate the shared memory of multi-threaded wasm ("RangeError: Out of memory" in initWasm).
// iPadOS reports itself as a Mac with touch.
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (ios) ort.env.wasm.numThreads = 1;

const video = document.getElementById('video') as HTMLVideoElement;
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

/** A model file from public/models, or undefined when it is missing (the dev server answers unknown paths with index.html). */
async function readModel(file: string): Promise<Uint8Array | undefined> {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${file}`);
  if (!r.ok || r.headers.get('content-type')?.includes('text/html')) return undefined;
  return new Uint8Array(await r.arrayBuffer());
}

async function main() {
  setStatus('Lade Bilderkennung …');
  let cv: unknown, models: Awaited<ReturnType<typeof loadModels>>;
  try {
    [cv, models] = await Promise.all([loadOpenCV(), loadModels(readModel), startCamera(video)]);
  } catch (e) {
    setStatus('');
    setError((e as Error).message);
    return;
  }
  setStatus('');
  let last = performance.now();
  // shortcut: one frame at a time, no smoothing across frames; add voting per slot if the result flickers
  for (;;) {
    await new Promise(requestAnimationFrame);
    if (!video.videoWidth) continue;
    if (canvas.width !== video.videoWidth) [canvas.width, canvas.height] = [video.videoWidth, video.videoHeight];
    ctx.drawImage(video, 0, 0);
    let parts, timing: Timing;
    try {
      ({ parts, timing } = await detectParts(cv, models, ctx.getImageData(0, 0, canvas.width, canvas.height)));
    } catch (e) {
      console.error(e);
      continue;
    }
    const trees = compose(parts);
    const current = mainTree(trees, canvas.width, canvas.height);
    renderTree(current);
    if (debug) {
      const now = performance.now();
      drawParts(parts, current, video);
      renderParts(parts);
      setStatus(`${(1000 / (now - last)).toFixed(1)} fps · ${parts.length} Teile · ${trees.length} Bäume · Erkennung ${timing.detectMs.toFixed(0)} ms · Klassifizierung ${timing.classifyMs.toFixed(0)} ms`);
      last = now;
    }
  }
}

void main();
