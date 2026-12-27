import { describe, expect, it } from 'vitest';
import { decode } from '../src/ml/models';

/** Fake YOLO pose output [4 + classes + 12, n] from rows of {cls, score, box, kpts}. */
function output(classes: number, dets: { cls: number; score: number; box: number[]; kpts: number[] }[]) {
  const rows = 4 + classes + 12, n = dets.length, out = new Float32Array(rows * n);
  dets.forEach((d, i) => {
    d.box.forEach((v, r) => (out[r * n + i] = v));
    out[(4 + d.cls) * n + i] = d.score;
    d.kpts.forEach((v, j) => (out[(4 + classes + j) * n + i] = v));
  });
  return { out, n };
}
const kp = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, 1, x1, y0, 1, x1, y1, 1, x0, y1, 1];

describe('decode', () => {
  it('keeps confident parts, drops overlaps and maps back to frame pixels', () => {
    const { out, n } = output(6, [
      { cls: 0, score: 0.9, box: [100, 100, 64, 100], kpts: kp(68, 50, 132, 150) },
      { cls: 4, score: 0.6, box: [102, 101, 64, 100], kpts: kp(70, 51, 134, 151) }, // same place, weaker: dropped
      { cls: 2, score: 0.8, box: [100, 25, 64, 50], kpts: kp(68, 0, 132, 50) },
      { cls: 3, score: 0.2, box: [300, 300, 64, 50], kpts: kp(0, 0, 1, 1) }, // below the threshold
    ]);
    const dets = decode(out, n, 6, (x, y) => ({ x: x * 2, y: y * 2 - 10 }));
    expect(dets.map((d) => d.cls)).toEqual([0, 2]);
    expect(dets[0].box).toEqual([136, 90, 264, 290]);
    expect(dets[0].quad).toEqual([{ x: 136, y: 90 }, { x: 264, y: 90 }, { x: 264, y: 290 }, { x: 136, y: 290 }]);
  });
});
