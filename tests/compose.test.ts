import { describe, expect, it } from 'vitest';
import { compose, confident, mainTree, toForestTree, type Part, type PartKind } from '../src/forest/compose';
import { score } from '../src/score/score';
import type { Quad } from '../src/types';

const W = 64, H = 100; // card size in px
const rect = (x: number, y: number, w: number, h: number): Quad => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const rotate = (q: Quad, deg: number): Quad => {
  const t = (deg * Math.PI) / 180;
  return q.map((p) => ({ x: p.x * Math.cos(t) - p.y * Math.sin(t), y: p.x * Math.sin(t) + p.y * Math.cos(t) })) as Quad;
};
/** A tree at x with the visible part of each given slot, like the detector reports them. */
const forestTree = (x: number, slots: PartKind[], species = 'linde'): Part[] => [
  { kind: 'tree', quad: rect(x, 0, W, H), species },
  ...slots.map((s): Part => ({
    kind: s,
    species: `${s}@${species}`,
    quad: { top: rect(x, -H / 2, W, H / 2), bottom: rect(x, H, W, H / 2), left: rect(x - W / 2, 0, W / 2, H), right: rect(x + W, 0, W / 2, H) }[s as 'top'],
  })),
];
const names = (ps: Part[]) => ps.map((p) => p.species);

describe('compose', () => {
  it('assigns each half to its slot', () => {
    const [t] = compose(forestTree(0, ['top', 'bottom', 'left', 'right']));
    expect([names(t.top), names(t.bottom), names(t.left), names(t.right)]).toEqual([['top@linde'], ['bottom@linde'], ['left@linde'], ['right@linde']]);
  });

  it('keeps neighbouring trees apart, even when their halves touch', () => {
    const trees = compose([...forestTree(0, ['right']), ...forestTree(2 * W + 4, ['left', 'top'], 'eiche')]);
    expect(trees.map((t) => [t.tree.species, names(t.left), names(t.right), names(t.top)])).toEqual([
      ['linde', [], ['right@linde'], []],
      ['eiche', ['left@eiche'], [], ['top@eiche']],
    ]);
  });

  it('works on a rotated photo and keeps stacked cards in one slot', () => {
    const parts = [...forestTree(0, ['bottom', 'bottom']), { kind: 'top', quad: rect(0, -400, W, H / 2) } as Part];
    const [t] = compose(parts.map((p) => ({ ...p, quad: rotate(p.quad, 30) })));
    expect(t.bottom).toHaveLength(2);
    expect(t.top).toHaveLength(0); // far away from any tree: dropped
  });

  // Right slot of a tree at x = 0: n-th half outward.
  const hare = (n: number, kind: PartKind = 'right', species = 'feldhase'): Part => ({ kind, species, quad: rect(W + (n * W) / 2, 0, W / 2, H) });

  it('grows a slot outward and corrects a half detected as the opposite kind', () => {
    const parts = [...forestTree(0, []), hare(2), hare(1, 'left'), hare(0)];
    const [t] = compose(parts);
    expect(t.right).toEqual([parts[3], parts[2], parts[1]]);
    expect(t.right.map((p) => p.kind)).toEqual(['right', 'right', 'right']);
    expect(t.left).toHaveLength(0);
  });

  it('grows a slot on a rotated photo', () => {
    const [t] = compose([...forestTree(0, []), hare(0), hare(1), hare(2)].map((p) => ({ ...p, quad: rotate(p.quad, 30) })));
    expect(t.right).toHaveLength(3);
  });

  it('leaves a neighbouring tree its own half next to a stack', () => {
    const own: Part = { kind: 'left', species: 'feldhase', quad: rect(2.5 * W, 0, W / 2, H) };
    const [a, b] = compose([...forestTree(0, []), ...forestTree(3 * W, []), hare(0), hare(1), hare(2), own]);
    expect([a.right.length, b.left]).toEqual([3, [own]]);
  });

  it('does not attach a different species further out', () => {
    const [t] = compose([...forestTree(0, []), hare(0), hare(1, 'right', 'igel')]);
    expect(names(t.right)).toEqual(['feldhase']);
  });

  it('scores a real photo with three hares in one slot', () => {
    const part = (kind: PartKind, species: string, symbol: string, ...q: number[][]): Part =>
      ({ kind, species, symbol, quad: q.map(([x, y]) => ({ x, y })) as Quad });
    const [t] = compose([
      part('top', 'kaisermantel', 'eiche', [671, 531], [941, 522], [942, 738], [666, 748]),
      part('tree', 'tanne', 'tanne', [663, 749], [946, 733], [973, 1171], [690, 1186]),
      part('bottom', 'hirschkaefer', 'ahorn', [680, 1187], [961, 1163], [977, 1381], [689, 1407]),
      part('left', 'mopsfledermaus', 'kastanie', [525, 747], [666, 747], [677, 1181], [533, 1178]),
      part('right', 'feldhase', 'ahorn', [955, 735], [1089, 735], [1096, 1162], [960, 1163]),
      part('left', 'feldhase', 'tanne', [1092, 736], [1224, 735], [1231, 1159], [1099, 1161]),
      part('right', 'feldhase', 'ahorn', [1222, 733], [1355, 731], [1370, 1154], [1236, 1155]),
    ]);
    expect([t.top.length, t.bottom.length, t.left.length, t.right.length]).toEqual([1, 1, 1, 3]);
    const [s] = score([toForestTree(t)], { cave: 0, answers: {} }).trees;
    expect(s.right.map((p) => p.points)).toEqual([3, 3, 3]);
    expect(s.tree.points).toBe(12);
  });

  it('picks the tree closest to the frame centre', () => {
    const trees = compose([...forestTree(0, []), ...forestTree(300, [], 'eiche')]);
    expect(mainTree(trees, 700, 100)?.tree.species).toBe('eiche');
  });

  it('is confident when the tree card is sure, with or without halves', () => {
    const t = (tree: Partial<Part>) => compose([{ kind: 'tree', quad: rect(0, 0, W, H), score: 0.9, speciesScore: 0.9, ...tree }])[0];
    expect(confident(t({}))).toBe(true);
    expect(confident(t({ score: 0.4 }))).toBe(false);
    expect(confident(t({ speciesScore: 0.4 }))).toBe(false);
    expect(confident(t({ kind: 'sapling', speciesScore: undefined }))).toBe(true);
  });

  it('strips geometry and scores for the forest', () => {
    const [t] = compose([...forestTree(0, ['top']).map((p) => ({ ...p, score: 0.9, symbol: 's', symbolScore: 0.9 }))]);
    expect(toForestTree(t)).toEqual({
      tree: { kind: 'tree', species: 'linde', symbol: 'linde' },
      top: [{ kind: 'top', species: 'top@linde', symbol: 's' }],
      bottom: [], left: [], right: [],
    });
  });

  it('keeps an unsure symbol and marks it', () => {
    const half = (symbolScore: number) =>
      toForestTree(compose(forestTree(0, ['top']).map((p) => ({ ...p, symbol: 's', symbolScore })))[0]).top[0];
    expect(half(0.89)).toEqual({ kind: 'top', species: 'top@linde', symbol: 's', unsure: true });
    expect(half(0.9)).toEqual({ kind: 'top', species: 'top@linde', symbol: 's' });
  });

  it('takes the species as a tree card symbol and never marks it', () => {
    const [t] = compose(forestTree(0, []).map((p) => ({ ...p, symbol: 'eiche', symbolScore: 0.2 })));
    expect(toForestTree(t).tree).toEqual({ kind: 'tree', species: 'linde', symbol: 'linde' });
  });
});
