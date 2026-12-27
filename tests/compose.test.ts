import { describe, expect, it } from 'vitest';
import { compose, confident, mainTree, toForestTree, type Part, type PartKind } from '../src/forest/compose';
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
    const [t] = compose([...forestTree(0, ['top']).map((p) => ({ ...p, score: 0.9, symbol: 's' }))]);
    expect(toForestTree(t)).toEqual({
      tree: { kind: 'tree', species: 'linde', symbol: 's' },
      top: [{ kind: 'top', species: 'top@linde', symbol: 's' }],
      bottom: [], left: [], right: [],
    });
  });
});
