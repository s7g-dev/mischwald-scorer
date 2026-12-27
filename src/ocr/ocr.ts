import { createWorker, type Worker } from 'tesseract.js';
import type { OcrResult } from '../types';
import { loadOpenCV } from '../cv/opencv';

const SCALE = 2;

const isNode = typeof window === 'undefined';
let worker: Promise<Worker> | undefined;
let queue: Promise<unknown> = Promise.resolve();

async function getWorker() {
  if (isNode) {
    const { createRequire } = await import('node:module');
    const { dirname, join } = await import('node:path');
    const pkg = createRequire(import.meta.url).resolve('@tesseract.js-data/deu/package.json');
    return createWorker('deu', 1, { langPath: join(dirname(pkg), '4.0.0_best_int'), gzip: true });
  }
  const base = `${import.meta.env.BASE_URL}vendor/tesseract/`;
  return createWorker('deu', 1, { workerPath: `${base}worker.min.js`, corePath: base, langPath: base });
}

// 2x upscale + grayscale + CLAHE: card text is small and low-contrast on grey bars; this lifted name hit-rate in tests
async function enhance(img: ImageData): Promise<ImageData> {
  const cv = await loadOpenCV();
  const src = cv.matFromImageData(img), d = new cv.Mat(), out = new cv.Mat();
  const clahe = new cv.CLAHE(3, new cv.Size(8, 8));
  try {
    cv.resize(src, d, new cv.Size(img.width * SCALE, img.height * SCALE), 0, 0, cv.INTER_CUBIC);
    cv.cvtColor(d, d, cv.COLOR_RGBA2GRAY);
    clahe.apply(d, d);
    cv.cvtColor(d, out, cv.COLOR_GRAY2RGBA);
    const data = new Uint8ClampedArray(out.data);
    return typeof ImageData !== 'undefined'
      ? new ImageData(data, out.cols, out.rows)
      : ({ data, width: out.cols, height: out.rows } as ImageData);
  } finally {
    [src, d, out].forEach((m) => m.delete());
    clahe.delete();
  }
}

async function toInput(img: ImageData | HTMLCanvasElement): Promise<any> {
  const raw = !isNode && img instanceof HTMLCanvasElement ? img.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, img.width, img.height) : (img as ImageData);
  img = await enhance(raw);
  if (!isNode) {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d', { willReadFrequently: true })!.putImageData(img, 0, 0);
    return c;
  }
  const { PNG } = await import('pngjs');
  const png = new PNG({ width: img.width, height: img.height });
  png.data = Buffer.from((img as ImageData).data.buffer);
  return PNG.sync.write(png);
}

export function recognize(img: ImageData | HTMLCanvasElement): Promise<OcrResult> {
  const job = queue.then(async () => {
    const w = await (worker ??= getWorker().then(async (w) => {
      await w.setParameters({ tessedit_pageseg_mode: '11' as any }); // sparse text: card text is scattered
      return w;
    }));
    const { data } = await w.recognize(await toInput(img), {}, { blocks: true });
    const text = data.text;
    const boxes = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({
      text: l.text.trim(),
      x0: l.bbox.x0 / SCALE, y0: l.bbox.y0 / SCALE, x1: l.bbox.x1 / SCALE, y1: l.bbox.y1 / SCALE,
    }));
    return { text, lines: text.split('\n').map((l) => l.trim()).filter(Boolean), boxes };
  });
  queue = job.catch(() => undefined);
  return job;
}
