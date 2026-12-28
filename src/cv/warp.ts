import type { Quad } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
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

const toImageData = (data: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): ImageData =>
  typeof ImageData !== 'undefined' ? new ImageData(data, width, height) : ({ data, width, height, colorSpace: 'srgb' } as ImageData);
