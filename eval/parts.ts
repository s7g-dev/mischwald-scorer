// Scores detected parts against labelme shapes of real frames. Pure: labels and coordinates only.
import { PARTS, type Part, type PartKind } from '../src/forest/compose';
import { iou } from '../src/ml/models';
import type { Point, Quad } from '../src/types';

export type Label = Pick<Part, 'kind' | 'species' | 'symbol' | 'quad'>;

/** Clockwise from top-left, the same rule as order_corners in ml/mischwald_ml/common.py. */
function orderCorners(pts: Point[]): Quad {
  const cx = pts.reduce((s, p) => s + p.x, 0) / 4, cy = pts.reduce((s, p) => s + p.y, 0) / 4;
  const angle = (p: Point) => (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI;
  const sorted = [...pts].sort((a, b) => angle(a) - angle(b));
  const off = sorted.map((p) => Math.abs(((angle(p) + 135 + 540) % 360) - 180));
  const first = off.indexOf(Math.min(...off));
  return [...sorted.slice(first), ...sorted.slice(0, first)] as Quad;
}

/** labelme shape -> label, read like parse_label in ml/mischwald_ml/common.py. */
export function readLabel(label: string, points: number[][]): Label {
  const [kind, species, symbol] = label.trim().toLowerCase().split('/').map((b) => b.trim());
  if (!PARTS.includes(kind as PartKind) || points.length !== 4) throw new Error(`bad label shape: ${label} (${points.length} points)`);
  return {
    kind: kind as PartKind,
    species: species || undefined,
    symbol: symbol || (kind === 'tree' && species) || undefined,
    quad: orderCorners(points.map(([x, y]) => ({ x, y }))),
  };
}

type Count = { labels: number; matched: number; false: number; type: number; species: number; speciesOf: number; symbol: number; symbolOf: number; corner: number };
/** `expected → found` -> frame and confidence of every occurrence. */
type Mixups = Map<string, string[]>;
export type Score = { counts: Record<PartKind | 'total', Count>; species: Mixups; symbol: Mixups };

export const newScore = (): Score => ({
  counts: Object.fromEntries([...PARTS, 'total'].map((k) => [k, { labels: 0, matched: 0, false: 0, type: 0, species: 0, speciesOf: 0, symbol: 0, symbolOf: 0, corner: 0 }])) as Score['counts'],
  species: new Map(),
  symbol: new Map(),
});

const box = (q: Quad): [number, number, number, number] => {
  const xs = q.map((p) => p.x), ys = q.map((p) => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function scoreFrame(score: Score, frame: string, labels: Label[], parts: Part[]) {
  const add = (kind: PartKind, key: keyof Count, n = 1) => {
    score.counts[kind][key] += n;
    score.counts.total[key] += n;
  };
  // Part type is ignored here, so a left/right mix-up counts as a type error, not as a miss.
  const pairs = labels
    .flatMap((l, i) => parts.map((p, j) => ({ i, j, iou: iou(box(l.quad), box(p.quad)) })))
    .filter((m) => m.iou >= 0.5)
    .sort((a, b) => b.iou - a.iou);
  const found = new Map<number, Part>(), used = new Set<number>();
  for (const { i, j } of pairs) {
    if (found.has(i) || used.has(j)) continue;
    found.set(i, parts[j]);
    used.add(j);
  }
  labels.forEach((l, i) => {
    add(l.kind, 'labels');
    const p = found.get(i);
    if (!p) return;
    add(l.kind, 'matched');
    if (p.kind === l.kind) add(l.kind, 'type');
    add(l.kind, 'corner', l.quad.reduce((s, c, k) => s + dist(c, p.quad[k]), 0) / 4 / dist(l.quad[0], l.quad[2]));
    if (l.kind === 'sapling') return; // the app does not classify saplings
    for (const key of ['species', 'symbol'] as const) {
      if (!l[key]) continue;
      add(l.kind, `${key}Of`);
      if (p[key] === l[key]) add(l.kind, key);
      else {
        const mix = `${l[key]} → ${p[key] ?? 'none'}`;
        const conf = p[`${key}Score`];
        score[key].set(mix, [...(score[key].get(mix) ?? []), conf === undefined ? frame : `${frame} ${conf.toFixed(2)}`]);
      }
    }
  });
  parts.forEach((p, j) => used.has(j) || add(p.kind, 'false'));
}

export function scoreRows({ counts }: Score) {
  const f = (a: number, b: number) => (b ? (a / b).toFixed(2) : '-');
  return Object.entries(counts).map(([part, c]) => ({
    part, labels: c.labels, recall: f(c.matched, c.labels), 'false parts': c.false, 'type acc': f(c.type, c.matched),
    'species acc': f(c.species, c.speciesOf), 'symbol acc': f(c.symbol, c.symbolOf),
    'corner error': c.matched ? `${((100 * c.corner) / c.matched).toFixed(1)}%` : '-',
  }));
}

/** Most frequent first. */
export const mixupLines = (mix: Mixups) =>
  [...mix].sort((a, b) => b[1].length - a[1].length).map(([m, frames]) => `${m}: ${frames.length} (${frames.join(', ')})`);
