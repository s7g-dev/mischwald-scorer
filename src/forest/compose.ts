import type { Point, Quad } from '../types';

/** Detector classes, same order as ml/mischwald_ml/common.py PARTS. */
export const PARTS = ['tree', 'sapling', 'top', 'bottom', 'left', 'right'] as const;
export type PartKind = (typeof PARTS)[number];
export type Slot = 'top' | 'bottom' | 'left' | 'right';

/** One detected card part: a tree/sapling card or the visible half of a split card. Quad = TL, TR, BR, BL of the upright part. */
export type Part = { kind: PartKind; quad: Quad; species?: string; symbol?: string; score?: number; speciesScore?: number };
export type Tree = { tree: Part } & Record<Slot, Part[]>;

/** A part without geometry and scores: what the scoring module works on. */
export type Card = Pick<Part, 'kind' | 'species' | 'symbol'>;
export type ForestTree = { tree: Card } & Record<Slot, Card[]>;

const MIN_CONF = 0.6;

// Centre of each visible half in the tree's own frame (tree spans -0.5..0.5 on both axes): half a card width/height beyond the edge.
const EXPECTED: Record<Slot, Point> = { top: { x: 0, y: -0.75 }, bottom: { x: 0, y: 0.75 }, left: { x: -0.75, y: 0 }, right: { x: 0.75, y: 0 } };
const MAX_DIST = 0.35;

const centre = (q: Quad): Point => ({ x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 });

/** Point in the tree's coordinate frame, using its mean edge vectors (enough for the mild perspective of a phone photo). */
function local(tree: Quad, p: Point): Point {
  const c = centre(tree);
  const ex = { x: (tree[1].x - tree[0].x + tree[2].x - tree[3].x) / 2, y: (tree[1].y - tree[0].y + tree[2].y - tree[3].y) / 2 };
  const ey = { x: (tree[3].x - tree[0].x + tree[2].x - tree[1].x) / 2, y: (tree[3].y - tree[0].y + tree[2].y - tree[1].y) / 2 };
  const det = ex.x * ey.y - ex.y * ey.x;
  const dx = p.x - c.x, dy = p.y - c.y;
  return { x: (dx * ey.y - dy * ey.x) / det, y: (ex.x * dy - ex.y * dx) / det };
}

/** Assign every half to the tree whose matching edge it lies against. Halves that fit no tree are dropped. */
export function compose(parts: Part[]): Tree[] {
  const trees: Tree[] = parts
    .filter((p) => p.kind === 'tree' || p.kind === 'sapling')
    .map((tree) => ({ tree, top: [], bottom: [], left: [], right: [] }));
  for (const half of parts) {
    if (half.kind === 'tree' || half.kind === 'sapling') continue;
    let best: Tree | undefined, bestD = MAX_DIST;
    for (const t of trees) {
      const p = local(t.tree.quad, centre(half.quad)), e = EXPECTED[half.kind];
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bestD) [best, bestD] = [t, d];
    }
    best?.[half.kind].push(half);
  }
  return trees;
}

/** The tree being scanned: the one closest to the frame centre. */
export function mainTree(trees: Tree[], width: number, height: number): Tree | undefined {
  const d = (t: Tree) => Math.hypot(centre(t.tree.quad).x - width / 2, centre(t.tree.quad).y - height / 2);
  return [...trees].sort((a, b) => d(a) - d(b))[0];
}

/** The tree card itself is sure enough to add; attached halves may be missing or unsure. A sapling has no species. */
export const confident = (t: Tree): boolean =>
  (t.tree.score ?? 0) >= MIN_CONF && (t.tree.kind === 'sapling' || (t.tree.speciesScore ?? 0) >= MIN_CONF);

const card = ({ kind, species, symbol }: Part): Card => ({ kind, species, symbol });
export const toForestTree = (t: Tree): ForestTree => ({
  tree: card(t.tree),
  top: t.top.map(card),
  bottom: t.bottom.map(card),
  left: t.left.map(card),
  right: t.right.map(card),
});
