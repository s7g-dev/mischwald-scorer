import { UNSUPPORTED, type Card, type Points, type Result } from '../cards/Card';
import { SLOTS, type ForestTree, type Slot } from '../forest/compose';
import { Forest, type CardEntry, type Entry } from './Forest';

export type { Points };
/** What a photo cannot show: cards under the cave and the answers to card questions, keyed by card slug. */
export type Inputs = { cave: number; answers: Record<string, boolean> };
export type TreeScore = { tree: Points; total: number } & Record<Slot, Points[]>;
/** `needs`: the cards in the forest that have a question. */
export type ForestScore = { trees: TreeScore[]; cave: number; saplings: number; total: number; needs: Card[] };

/** Recomputes everything from scratch. */
export function score(trees: ForestTree[], inputs: Inputs): ForestScore {
  const forest = new Forest(trees, inputs);
  const treeScores = scoreTrees(trees.length, forest);
  return {
    trees: treeScores,
    cave: inputs.cave,
    saplings: trees.filter((t) => t.tree.kind === 'sapling').length,
    total: treeScores.reduce((sum, t) => sum + t.total, 0) + inputs.cave,
    needs: cardsWithQuestion(forest),
  };
}

function scoreTrees(treeCount: number, forest: Forest): TreeScore[] {
  const trees = Array.from({ length: treeCount }, emptyTreeScore);
  const creditedTree = new Map<string, number>();
  for (const entry of forest.entries) {
    const result = creditOnce(scoreEntry(entry, forest), entry.treeIndex, creditedTree);
    addPoints(trees[entry.treeIndex], entry.slot, { points: result.points, reason: result.reason });
  }
  return trees;
}

function emptyTreeScore(): TreeScore {
  return { tree: { points: 0, reason: '' }, total: 0, top: [], bottom: [], left: [], right: [] };
}

function scoreEntry(entry: Entry, forest: Forest): Result {
  if (entry.placed.kind === 'sapling') return { points: 0, reason: 'Baumsprössling' };
  if (!entry.placed.species) return { points: 0, reason: 'Art unbekannt' };
  if (!entry.card) return UNSUPPORTED;
  return entry.card.score(entry as CardEntry, forest);
}

/** Later copies of a group score nothing and point to the tree that carries the points. */
function creditOnce(result: Result, treeIndex: number, creditedTree: Map<string, number>): Result {
  if (!result.group) return result;
  const first = creditedTree.get(result.group);
  if (first === undefined) {
    creditedTree.set(result.group, treeIndex);
    return result;
  }
  return { points: 0, reason: `bereits gezählt bei Baum ${first + 1}` };
}

function addPoints(tree: TreeScore, slot: Slot | undefined, points: Points): void {
  if (slot) tree[slot].push(points);
  else tree.tree = points;
  tree.total += points.points;
}

function cardsWithQuestion(forest: Forest): Card[] {
  const cards = forest.entries.flatMap((entry) => (entry.card?.question ? [entry.card] : []));
  return [...new Set(cards)];
}
