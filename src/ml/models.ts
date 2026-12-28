import * as ort from 'onnxruntime-web/wasm';
import { warpQuad } from '../cv/warp';
import { PARTS, type Part } from '../forest/compose';
import type { Quad } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Meta = { task: string; imgsz: number; names: string[] };
type Model = { session: ort.InferenceSession; meta: Meta };
export type Models = { detector: Model; species?: Model; symbol?: Model };
export type Timing = { detectMs: number; classifyMs: number };

const CONF = 0.4;
const IOU = 0.5;

/** Loads public/models/{detector,species,symbol}.onnx + .json. `read` returns undefined for a missing file. */
export async function loadModels(read: (file: string) => Promise<Uint8Array | undefined>): Promise<Models> {
  const one = async (name: string): Promise<Model | undefined> => {
    const [bytes, meta] = await Promise.all([read(`${name}.onnx`), read(`${name}.json`)]);
    if (!bytes || !meta) return undefined;
    return { session: await ort.InferenceSession.create(bytes), meta: JSON.parse(new TextDecoder().decode(meta)) };
  };
  const [detector, species, symbol] = await Promise.all(['detector', 'species', 'symbol'].map(one));
  if (!detector) throw new Error('Kein Erkennungsmodell gefunden (public/models/detector.onnx). Anleitung: ml/README.md');
  if (detector.meta.names.join() !== PARTS.join()) throw new Error(`detector classes ${detector.meta.names} != ${PARTS}`);
  return { detector, species, symbol };
}

/** RGBA ImageData -> 1×3×h×w float tensor in [0, 1], as ultralytics expects. */
function toTensor(img: ImageData): ort.Tensor {
  const { data, width: w, height: h } = img, n = w * h, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    out[i] = data[i * 4] / 255;
    out[n + i] = data[i * 4 + 1] / 255;
    out[2 * n + i] = data[i * 4 + 2] / 255;
  }
  return new ort.Tensor('float32', out, [1, 3, h, w]);
}

/**
 * Resize keeping the aspect ratio and pad with grey to size×size (ultralytics letterbox).
 * Shrinks by area averaging: linear skips pixels beyond 2×, aliasing print patterns so parts go undetected.
 */
function letterbox(cv: any, img: ImageData, size: number) {
  const scale = Math.min(size / img.width, size / img.height);
  const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
  const padX = Math.floor((size - w) / 2), padY = Math.floor((size - h) / 2);
  const src = cv.matFromImageData(img), small = new cv.Mat(), out = new cv.Mat();
  try {
    cv.resize(src, small, new cv.Size(w, h), 0, 0, scale < 1 ? cv.INTER_AREA : cv.INTER_LINEAR);
    cv.copyMakeBorder(small, out, padY, size - h - padY, padX, size - w - padX, cv.BORDER_CONSTANT, new cv.Scalar(114, 114, 114, 255));
    const data = new Uint8ClampedArray(out.data);
    return { img: { data, width: size, height: size } as ImageData, scale, padX, padY };
  } finally {
    [src, small, out].forEach((m) => m.delete());
  }
}

type Det = { cls: number; score: number; box: [number, number, number, number]; quad: Quad };

export const iou = (a: Det['box'], b: Det['box']) => {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const i = w * h;
  return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i);
};

/**
 * YOLO pose output [1, 4 + classes + 3·4, N] (box cx cy w h, class scores, 4 keypoints x y v) -> parts in frame pixels.
 * NMS is class-agnostic: one place in the picture is one part.
 */
export function decode(out: Float32Array, n: number, classes: number, map: (x: number, y: number) => { x: number; y: number }, conf = CONF): Det[] {
  const at = (row: number, i: number) => out[row * n + i];
  const dets: Det[] = [];
  for (let i = 0; i < n; i++) {
    let cls = 0;
    for (let c = 1; c < classes; c++) if (at(4 + c, i) > at(4 + cls, i)) cls = c;
    const score = at(4 + cls, i);
    if (score < conf) continue;
    const a = map(at(0, i) - at(2, i) / 2, at(1, i) - at(3, i) / 2), b = map(at(0, i) + at(2, i) / 2, at(1, i) + at(3, i) / 2);
    const k = 4 + classes;
    const quad = [0, 1, 2, 3].map((j) => map(at(k + j * 3, i), at(k + j * 3 + 1, i))) as Quad;
    dets.push({ cls, score, box: [a.x, a.y, b.x, b.y], quad });
  }
  dets.sort((a, b) => b.score - a.score);
  const kept: Det[] = [];
  for (const d of dets) if (!kept.some((e) => iou(e.box, d.box) > IOU)) kept.push(d);
  return kept;
}

async function classify(model: Model, crop: ImageData): Promise<{ name: string; score: number }> {
  const r = await model.session.run({ [model.session.inputNames[0]]: toTensor(crop) });
  const p = r[model.session.outputNames[0]].data as Float32Array;
  let best = 0;
  for (let i = 1; i < p.length; i++) if (p[i] > p[best]) best = i;
  return { name: model.meta.names[best], score: p[best] };
}

/** Detect all parts in a frame and name each with the classifiers. */
export async function detectParts(cv: any, models: Models, frame: ImageData): Promise<{ parts: Part[]; timing: Timing }> {
  const t0 = performance.now();
  const { detector } = models, size = detector.meta.imgsz;
  const lb = letterbox(cv, frame, size);
  const r = await detector.session.run({ [detector.session.inputNames[0]]: toTensor(lb.img) });
  const out = r[detector.session.outputNames[0]];
  const map = (x: number, y: number) => ({ x: (x - lb.padX) / lb.scale, y: (y - lb.padY) / lb.scale });
  const dets = decode(out.data as Float32Array, out.dims[2], PARTS.length, map);
  const t1 = performance.now();
  const parts: Part[] = [];
  for (const d of dets) {
    const part: Part = { kind: PARTS[d.cls], quad: d.quad, score: d.score };
    if (part.kind !== 'sapling' && (models.species || models.symbol)) {
      const size = (models.species ?? models.symbol)!.meta.imgsz;
      const crop = warpQuad(cv, frame, d.quad, size, size);
      if (models.species) ({ name: part.species, score: part.speciesScore } = await classify(models.species, crop));
      if (models.symbol) ({ name: part.symbol, score: part.symbolScore } = await classify(models.symbol, crop));
    }
    parts.push(part);
  }
  return { parts, timing: { detectMs: t1 - t0, classifyMs: performance.now() - t1 } };
}
