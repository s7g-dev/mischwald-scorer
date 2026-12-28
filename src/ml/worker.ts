// Runs OpenCV and onnxruntime off the main thread; src/ml/detector.ts is the other end.
import { loadOpenCV } from '../cv/opencv';
import type { Part } from '../forest/compose';
import { detectParts, loadModels, type Timing } from './models';

export type Detection = { parts: Part[]; timing: Timing };
export type WorkerMessage = { type: 'ready' } | ({ type: 'result' } & Detection) | { type: 'error'; message: string };

/** A model file from public/models, or undefined when it is missing (the dev server answers unknown paths with index.html). */
async function readModel(file: string): Promise<Uint8Array | undefined> {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${file}`);
  if (!r.ok || r.headers.get('content-type')?.includes('text/html')) return undefined;
  return new Uint8Array(await r.arrayBuffer());
}

const post = (message: WorkerMessage) => self.postMessage(message);
const postError = (e: unknown) => post({ type: 'error', message: e instanceof Error ? e.message : String(e) });

const canvas = new OffscreenCanvas(1, 1);
const context = canvas.getContext('2d', { willReadFrequently: true })!;
const loading = Promise.all([loadOpenCV(), loadModels(readModel)]);
loading.then(() => post({ type: 'ready' }), postError);

self.onmessage = async ({ data: bitmap }: MessageEvent<ImageBitmap>) => {
  try {
    const [cv, models] = await loading;
    const { width, height } = bitmap;
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    post({ type: 'result', ...(await detectParts(cv, models, context.getImageData(0, 0, width, height))) });
  } catch (e) {
    bitmap.close();
    postError(e);
  }
};
