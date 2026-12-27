import { normalize } from './cards/match';
import type { CardMatch, Quad } from './types';

export type Track = {
  id: number;
  quad: Quad;
  firstSeen: number;
  lastSeen: number;
  status: 'new' | 'reading' | 'done';
  matches: CardMatch[];
  ocrText?: string;
  thumb?: ImageData;
};

const EXPIRE_MS = 2000;
const STABLE_MS = 500;
const MIN_IOU = 0.5;

export function pointInQuad(p: { x: number; y: number }, q: Quad): boolean {
  let inside = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const a = q[i], b = q[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const bbox = (q: Quad) => {
  const xs = q.map((p) => p.x), ys = q.map((p) => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

export function iou(a: Quad, b: Quad): number {
  const [a0, a1, a2, a3] = bbox(a), [b0, b1, b2, b3] = bbox(b);
  const w = Math.min(a2, b2) - Math.max(a0, b0), h = Math.min(a3, b3) - Math.max(a1, b1);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / ((a2 - a0) * (a3 - a1) + (b2 - b0) * (b3 - b1) - inter);
}

export class Tracker {
  tracks: Track[] = [];
  private nextId = 1;
  private lastUpdate = -Infinity;

  update(quads: Quad[], now: number): Track[] {
    this.lastUpdate = now;
    const pairs: { t: Track; qi: number; v: number }[] = [];
    this.tracks.forEach((t) =>
      quads.forEach((q, qi) => {
        const v = iou(t.quad, q);
        if (v >= MIN_IOU) pairs.push({ t, qi, v });
      }),
    );
    pairs.sort((a, b) => b.v - a.v);
    const usedT = new Set<Track>(), usedQ = new Set<number>();
    for (const { t, qi } of pairs) {
      if (usedT.has(t) || usedQ.has(qi)) continue;
      usedT.add(t);
      usedQ.add(qi);
      t.quad = quads[qi];
      t.lastSeen = now;
    }
    quads.forEach((quad, qi) => {
      if (usedQ.has(qi)) return;
      this.tracks.push({ id: this.nextId++, quad, firstSeen: now, lastSeen: now, status: 'new', matches: [] });
    });
    this.tracks = this.tracks.filter((t) => now - t.lastSeen < EXPIRE_MS);
    return this.tracks;
  }

  nextToRead(now: number): Track | undefined {
    return this.tracks.find(
      (t) => t.status === 'new' && t.firstSeen <= now - STABLE_MS && t.lastSeen === this.lastUpdate,
    );
  }
}

// Skip a match whose name is contained in one already present ("Fuchs" vs "Großer Fuchs"); a longer name replaces contained ones.
export function mergeMatches(have: CardMatch[], add: CardMatch[]): CardMatch[] {
  const out = [...have];
  for (const m of add) {
    const n = normalize(m.name);
    if (out.some((o) => o.slug === m.slug || normalize(o.name).includes(n))) continue;
    for (let i = out.length - 1; i >= 0; i--) if (n.includes(normalize(out[i].name))) out.splice(i, 1);
    out.push(m);
  }
  return out.sort((a, b) => b.score - a.score);
}
