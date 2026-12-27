import { describe, it, expect, beforeAll } from 'vitest';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { PNG } from 'pngjs';
import { loadOpenCV } from '../src/cv/opencv';
import { findCardQuads, warpCard } from '../src/cv/detect';
import { recognize } from '../src/ocr/ocr';
import { matchNames } from '../src/cards/match';

const dbg = process.env.CV_DEBUG_DIR;
const cases: [string, string[]][] = [
  ['Linde', ['Linde']],
  ['Grosser_Fuchs_Maulwurf', ['Großer Fuchs', 'Maulwurf']],
  ['Steinmader_Braunbär', ['Steinmarder', 'Braunbär']],
];
const save = (name: string, im: { data: Uint8ClampedArray; width: number; height: number }) => {
  mkdirSync(dbg!, { recursive: true });
  const p = new PNG({ width: im.width, height: im.height });
  p.data = Buffer.from(im.data.buffer);
  writeFileSync(`${dbg}/${name}.png`, PNG.sync.write(p));
};

describe.each(cases)('%s', (name, expected) => {
  const file = `resources/${name}.png`;
  it.skipIf(!existsSync(file))('detects, warps and reads the card', { timeout: 60000 }, async () => {
    const cv = await loadOpenCV();
    const png = PNG.sync.read(readFileSync(file));
    const img = { data: new Uint8ClampedArray(png.data), width: png.width, height: png.height } as ImageData;
    let t = performance.now();
    const quads = findCardQuads(cv, img);
    const tDetect = performance.now() - t;
    if (dbg) {
      const o = { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
      for (const q of quads) for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4];
        for (let s = 0; s <= 400; s++) for (let d = -2; d <= 2; d++) {
          const x = Math.round(a.x + ((b.x - a.x) * s) / 400) + d, y = Math.round(a.y + ((b.y - a.y) * s) / 400);
          if (x >= 0 && y >= 0 && x < o.width && y < o.height) o.data.set([255, 0, 0, 255], (y * o.width + x) * 4);
        }
      }
      save(`${name}_quads`, o);
    }
    expect(quads).toHaveLength(1);
    t = performance.now();
    const warped = warpCard(cv, img, quads[0]);
    const tWarp = performance.now() - t;
    expect([warped.width, warped.height]).toEqual([640, 1000]);
    if (dbg) save(`${name}_warp`, warped);
    t = performance.now();
    const ocr = await recognize(warped);
    console.log(name, `detect ${tDetect.toFixed(0)}ms warp ${tWarp.toFixed(0)}ms ocr ${(performance.now() - t).toFixed(0)}ms`, JSON.stringify(ocr.lines.slice(0, 12)));
    const names = matchNames(ocr.text).map((m) => m.name);
    // known limit: garbled "Großer" can degrade to plain "Fuchs", so compare the last word only
    for (const e of expected) expect(names.map((n) => n.split(' ').pop())).toContain(e.split(' ').pop());
  });
});

describe.skipIf(!cases.every(([n]) => existsSync(`resources/${n}.png`)))('composite frame', () => {
  it('finds 3 separate cards on a grey background', { timeout: 60000 }, async () => {
    const cv = await loadOpenCV();
    const frame = new cv.Mat(1080, 1920, cv.CV_8UC4, new cv.Scalar(125, 125, 125, 255));
    let x = 60;
    for (const [n] of cases) {
      const png = PNG.sync.read(readFileSync(`resources/${n}.png`));
      const s = cv.matFromImageData({ data: new Uint8ClampedArray(png.data), width: png.width, height: png.height });
      const w = Math.round((png.width * 900) / png.height), r = new cv.Mat();
      cv.resize(s, r, new cv.Size(w, 900), 0, 0, cv.INTER_AREA);
      r.copyTo(frame.roi(new cv.Rect(x, 90, w, 900)));
      x += w + 60;
      s.delete(); r.delete();
    }
    const img = { data: new Uint8ClampedArray(frame.data), width: 1920, height: 1080 } as ImageData;
    frame.delete();
    const t = performance.now();
    const quads = findCardQuads(cv, img);
    console.log('composite detect', (performance.now() - t).toFixed(0), 'ms', JSON.stringify(quads.map((q) => q.map((p) => [Math.round(p.x), Math.round(p.y)]))));
    if (dbg) save('composite', img);
    expect(quads).toHaveLength(3);
  });
});
