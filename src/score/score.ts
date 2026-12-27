import { BY_SLUG } from '../cards/catalog';
import type { Card, ForestTree, Slot } from '../forest/compose';
import { RULES, SLOTS, type Entry, type Result } from './rules';

export type Points = { points: number; reason: string };
/** What a photo cannot show: cards under the cave and the majorities against the other players. */
export type Inputs = { cave: number; mostLinden: boolean; mostTrees: boolean };
export type TreeScore = { tree: Points; total: number } & Record<Slot, Points[]>;
export type ForestScore = { trees: TreeScore[]; cave: number; saplings: number; total: number; needs: { linde: boolean; buntspecht: boolean } };

const typesOf = (c: Card): string[] =>
  c.kind === 'sapling' ? ['baum'] : [...(c.kind === 'tree' ? ['baum'] : []), ...(BY_SLUG.get(c.species ?? '')?.types ?? [])];

/** Recomputes everything from scratch. Entries run in forest order: tree, then top, bottom, left, right. */
export function score(forest: ForestTree[], inputs: Inputs): ForestScore {
  const all: Entry[] = forest.flatMap((tree, ti) => [
    { card: tree.tree, types: typesOf(tree.tree), tree, ti },
    ...SLOTS.flatMap((slot) => tree[slot].map((card) => ({ card, types: typesOf(card), slot, tree, ti }))),
  ]);
  const counted = new Map<string, number>();
  const trees: TreeScore[] = forest.map(() => ({ tree: { points: 0, reason: '' }, total: 0, top: [], bottom: [], left: [], right: [] }));
  for (const e of all) {
    let r: Result;
    if (e.card.kind === 'sapling') r = { points: 0, reason: 'Baumsprössling' };
    else if (!e.card.species) r = { points: 0, reason: 'Art unbekannt' };
    else if (!RULES[e.card.species]) r = { points: 0, reason: 'noch nicht unterstützt' };
    else {
      r = RULES[e.card.species]({ e, all, inputs });
      if (r.group) {
        const first = counted.get(r.group);
        if (first === undefined) counted.set(r.group, e.ti);
        else r = { points: 0, reason: `bereits gezählt bei Baum ${first + 1}` };
      }
    }
    const t = trees[e.ti];
    const p = { points: r.points, reason: r.reason };
    if (e.slot) t[e.slot].push(p);
    else t.tree = p;
    t.total += p.points;
  }
  const saplings = forest.filter((t) => t.tree.kind === 'sapling').length;
  return {
    trees,
    cave: inputs.cave,
    saplings,
    total: trees.reduce((a, t) => a + t.total, 0) + inputs.cave,
    needs: { linde: all.some((e) => e.card.species === 'linde'), buntspecht: all.some((e) => e.card.species === 'buntspecht') },
  };
}
