import type { Point, Quad } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const DETECT_SIDE = 960;
const MIN_AREA = 0.005;
const CLOSE_KERNELS = [5, 21];
const MIN_EDGE_DENSITY = 0.08;
const MIN_FILL = 0.9; // hull area / fitted rectangle area; blobs (faces, hands) fall below
const MIN_RATIO = 0.5;
const MAX_RATIO = 0.8;
const PAD = 6; // lets a card that fills the frame still form a closed contour (RETR_LIST keeps cards inside the padded-frame contour)
const OUT_W = 640;
const OUT_H = 1000;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const area = (q: Point[]) =>
  Math.abs(q.reduce((s, p, i) => s + p.x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * p.y, 0)) / 2;

/** Clockwise from top-left (image coords: y down). */
function order(pts: Point[]): Quad {
  const cx = pts.reduce((s, p) => s + p.x, 0) / 4;
  const cy = pts.reduce((s, p) => s + p.y, 0) / 4;
  const s = [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  // angles ascend clockwise on screen; start at the point with the smallest x+y (top-left)
  let k = 0;
  for (let i = 1; i < 4; i++) if (s[i].x + s[i].y < s[k].x + s[k].y) k = i;
  return [s[k], s[(k + 1) % 4], s[(k + 2) % 4], s[(k + 3) % 4]];
}

function ratio(q: Quad) {
  const w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
  const h = (dist(q[1], q[2]) + dist(q[0], q[3])) / 2;
  return Math.min(w, h) / Math.max(w, h);
}

const inside = (p: Point, q: Quad) => {
  let c = false;
  for (let i = 0, j = 3; i < 4; j = i++)
    if (q[i].y > p.y !== q[j].y > p.y && p.x < ((q[j].x - q[i].x) * (p.y - q[i].y)) / (q[j].y - q[i].y) + q[i].x) c = !c;
  return c;
};

export function findCardQuads(cv: any, img: ImageData): Quad[] {
  const src = cv.matFromImageData(img);
  const scale = Math.min(1, DETECT_SIDE / Math.max(img.width, img.height));
  const small = new cv.Mat(), padded = new cv.Mat(), gray = new cv.Mat(), raw = new cv.Mat(), sat = new cv.Mat(), satEdges = new cv.Mat(), closed = new cv.Mat();
  const contours = new cv.MatVector(), hier = new cv.Mat(), ch = new cv.MatVector();
  const found: { q: Quad; frame: boolean; dens: number }[] = [];
  try {
    cv.resize(src, small, new cv.Size(Math.round(img.width * scale), Math.round(img.height * scale)), 0, 0, cv.INTER_AREA);
    cv.copyMakeBorder(small, padded, PAD, PAD, PAD, PAD, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 255));
    cv.cvtColor(padded, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
    cv.Canny(gray, raw, 40, 120);
    // wood and card borders have similar brightness but different saturation: add the saturation channel's edges
    cv.cvtColor(padded, sat, cv.COLOR_RGBA2RGB);
    cv.cvtColor(sat, sat, cv.COLOR_RGB2HSV);
    cv.split(sat, ch);
    cv.GaussianBlur(ch.get(1), sat, new cv.Size(5, 5), 0);
    cv.Canny(sat, satEdges, 40, 120);
    cv.bitwise_or(raw, satEdges, raw);
    const minArea = MIN_AREA * small.cols * small.rows;
    const fw = padded.cols, fh = padded.rows;
    // pass 1: tight closing follows real card borders; pass 2: wide closing fuses art+text into a blob when the border is broken (blur, thumb)
    for (const k of CLOSE_KERNELS) {
      const kernel = cv.Mat.ones(k, k, cv.CV_8U);
      cv.morphologyEx(raw, closed, cv.MORPH_CLOSE, kernel);
      kernel.delete();
      cv.findContours(closed, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
      const count = contours.size();
      for (let i = 0; i < count; i++) {
        const c = contours.get(i);
        try {
          if (cv.contourArea(c) < minArea) continue;
          const hull = hullOf(cv, c);
          const pts = rectOf(cv, hull);
          hull.delete();
          if (!pts) continue;
          const q = order(pts);
          // frame-sized quad = card filling the whole image; only trust it when the ratio is really card-like
          const frame = area(q) > 0.85 * fw * fh;
          const [lo, hi] = frame ? [0.58, 0.7] : [MIN_RATIO, MAX_RATIO];
          const r = ratio(q);
          if (area(q) < minArea || r < lo || r > hi) continue;
          const dens = edgeDensity(cv, raw, q);
          if (dens < MIN_EDGE_DENSITY) continue;
          const clamped = q.map((p) => ({ x: Math.min(small.cols, Math.max(0, p.x - PAD)), y: Math.min(small.rows, Math.max(0, p.y - PAD)) })) as Quad;
          found.push({ q: clamped, frame, dens });
        } finally {
          c.delete();
        }
      }
    }
  } finally {
    [src, small, padded, gray, raw, sat, satEdges, closed, contours, hier, ch].forEach((m) => m.delete());
  }
  found.sort((a, b) => area(b.q) - area(a.q));
  const centre = (q: Quad) => ({ x: q.reduce((s, p) => s + p.x, 0) / 4, y: q.reduce((s, p) => s + p.y, 0) / 4 });
  const cands = found;
  const kept = cands.filter((f, i) => !cands.slice(0, i).some((big) => inside(centre(f.q), big.q)));
  return kept.map(({ q }) => q.map((p) => ({ x: p.x / scale, y: p.y / scale })) as Quad);
}

const hullOf = (cv: any, c: any) => {
  const h = new cv.Mat();
  cv.convexHull(c, h);
  return h;
};

/** 4 corners if the hull is a quad, or fills its bounding rectangle (rounded corners, thumb over a corner); else null. */
function rectOf(cv: any, hull: any): Point[] | null {
  const ap = new cv.Mat();
  try {
    cv.approxPolyDP(hull, ap, 0.02 * cv.arcLength(hull, true), true);
    if (ap.rows === 4) return Array.from({ length: 4 }, (_, j) => ({ x: ap.data32S[j * 2], y: ap.data32S[j * 2 + 1] }));
    const v = cv.RotatedRect.points(cv.minAreaRect(hull)).map((p: any) => ({ x: p.x, y: p.y }));
    return cv.contourArea(hull) >= MIN_FILL * area(v) ? v : null;
  } finally {
    ap.delete();
  }
}

/** Fraction of edge pixels inside the quad: cards (art, text) are busy, tables/floors/skin are smooth. */
function edgeDensity(cv: any, edges: any, q: Quad): number {
  const mask = cv.Mat.zeros(edges.rows, edges.cols, cv.CV_8U), tmp = new cv.Mat();
  const poly = cv.matFromArray(4, 1, cv.CV_32SC2, q.flatMap((p) => [Math.round(p.x), Math.round(p.y)]));
  try {
    const v = new cv.MatVector(); v.push_back(poly);
    cv.fillPoly(mask, v, new cv.Scalar(255));
    v.delete();
    cv.bitwise_and(edges, mask, tmp);
    return cv.countNonZero(tmp) / Math.max(1, cv.countNonZero(mask));
  } finally {
    mask.delete(); tmp.delete(); poly.delete();
  }
}

/** Returns the card straightened to 640x1000 (portrait). */
export function warpCard(cv: any, img: ImageData, q: Quad): ImageData {
  const sideways = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2 > (dist(q[1], q[2]) + dist(q[0], q[3])) / 2;
  // rotate point order so the long side becomes vertical
  // shortcut: upside-down cards not handled, add 180° retry when OCR finds nothing
  return warpQuad(cv, img, sideways ? [q[1], q[2], q[3], q[0]] : q, OUT_W, OUT_H);
}

/** Maps quad TL, TR, BR, BL onto a w×h image. */
export function warpQuad(cv: any, img: ImageData, q: Quad, w: number, h: number): ImageData {
  const src = cv.matFromImageData(img), dst = new cv.Mat();
  const from = cv.matFromArray(4, 1, cv.CV_32FC2, q.flatMap((a) => [a.x, a.y]));
  const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, w, 0, w, h, 0, h]);
  const M = cv.getPerspectiveTransform(from, to);
  try {
    cv.warpPerspective(src, dst, M, new cv.Size(w, h), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    return toImageData(new Uint8ClampedArray(dst.data), w, h);
  } finally {
    [src, dst, from, to, M].forEach((m) => m.delete());
  }
}

export const toImageData = (data: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): ImageData =>
  typeof ImageData !== 'undefined' ? new ImageData(data, width, height) : ({ data, width, height, colorSpace: 'srgb' } as ImageData);
