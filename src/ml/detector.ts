import type { Detection, WorkerMessage } from './worker';

/** The worker itself died, as opposed to one failed frame. */
export class DetectorCrashed extends Error {
  constructor() {
    super('Die Bilderkennung ist abgestürzt. Bitte die Seite neu laden.');
  }
}

/** Starts the detection worker; resolves once OpenCV and the models are loaded. One `detect` at a time. */
export async function startDetector(): Promise<{ detect(bitmap: ImageBitmap): Promise<Detection> }> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  let pending: { resolve(m: Detection): void; reject(e: Error): void } | undefined;
  let crashed: DetectorCrashed | undefined;

  const reply = () =>
    new Promise<Detection>((resolve, reject) => {
      if (crashed) reject(crashed);
      else pending = { resolve, reject };
    });

  worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
    if (data.type === 'error') pending?.reject(new Error(data.message));
    else pending?.resolve(data as Detection); // 'ready' carries nothing; its value is not used
  };
  worker.onerror = worker.onmessageerror = () => pending?.reject((crashed = new DetectorCrashed()));

  await reply(); // ready
  return {
    detect(bitmap) {
      const result = reply();
      if (!crashed) worker.postMessage(bitmap, [bitmap]);
      return result;
    },
  };
}
