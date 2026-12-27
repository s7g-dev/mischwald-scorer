import { warpCard } from './cv/detect';
import { recognize } from './ocr/ocr';
import { matchNames } from './cards/match';
import { pointInQuad } from './tracker';
import type { CardMatch, LineBox, Quad } from './types';

/** Warp one card quad and read its names. */
export async function readCard(cv: unknown, img: ImageData, quad: Quad) {
  const warped = warpCard(cv, img, quad);
  const { text } = await recognize(warped);
  return { warped, text, matches: matchNames(text) };
}

/** Assign whole-frame OCR lines to the quad containing the line centre; the rest is "loose". `scale` = OCR image / full frame. */
export function assignLines(boxes: LineBox[], scale: number, quads: Quad[]) {
  const owned: CardMatch[][] = quads.map(() => []);
  const loose: string[] = [];
  for (const b of boxes) {
    const c = { x: (b.x0 + b.x1) / 2 / scale, y: (b.y0 + b.y1) / 2 / scale };
    const i = quads.findIndex((q) => pointInQuad(c, q));
    if (i >= 0) owned[i].push(...matchNames(b.text));
    else loose.push(b.text);
  }
  return { owned, loose: matchNames(loose.join('\n')) };
}
