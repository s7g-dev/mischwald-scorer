import type { Card } from '../cards/Card';
import { BY_SLUG } from '../cards/catalog';
import type { CardType } from '../cards/data';
import { isTree, ofSpecies, type Predicate } from '../cards/rules';
import { SLOTS, type ForestTree, type PlacedCard, type Slot } from '../forest/compose';
import type { Inputs } from './score';

/** One card in the forest: a tree card (no slot) or a visible half. `card` is missing for unknown species. */
export type Entry = { placed: PlacedCard; card?: Card; types: CardType[]; slot?: Slot; tree: ForestTree; treeIndex: number };
/** An entry of a known species, as the rules get it. */
export type CardEntry = Entry & { card: Card };

export class Forest {
  /** In forest order: tree, then top, bottom, left, right. */
  readonly entries: Entry[];

  constructor(
    trees: ForestTree[],
    private readonly inputs: Inputs,
  ) {
    this.entries = trees.flatMap((tree, treeIndex) => [
      toEntry(tree.tree, tree, treeIndex),
      ...SLOTS.flatMap((slot) => tree[slot].map((placed) => toEntry(placed, tree, treeIndex, slot))),
    ]);
  }

  count(predicate: Predicate): number {
    return this.entries.filter(predicate).length;
  }

  distinctSpecies(predicate: Predicate): number {
    const species = this.entries.filter(predicate).map((entry) => entry.placed.species);
    return new Set(species.filter(Boolean)).size;
  }

  /** Trees, saplings and Holzbienen, which count as one more tree. */
  treeCount(): number {
    return this.count((entry) => !entry.slot) + this.count(ofSpecies('holzbiene'));
  }

  /** Trees of a species plus Holzbienen lying on them. */
  treesWithBees(slug: string): number {
    const trees = this.count((entry) => isTree(entry) && ofSpecies(slug)(entry));
    const bees = this.count((entry) => ofSpecies('holzbiene')(entry) && entry.tree.tree.kind === 'tree' && entry.tree.tree.species === slug);
    return trees + bees;
  }

  answeredYes(card: Card): boolean {
    return this.inputs.answers[card.slug] ?? false;
  }
}

function toEntry(placed: PlacedCard, tree: ForestTree, treeIndex: number, slot?: Slot): Entry {
  const card = BY_SLUG.get(placed.species ?? '');
  return { placed, card, types: typesOf(placed, card), slot, tree, treeIndex };
}

function typesOf(placed: PlacedCard, card?: Card): CardType[] {
  if (placed.kind === 'sapling') return ['baum'];
  const ownTypes = card?.types ?? [];
  return placed.kind === 'tree' ? ['baum', ...ownTypes] : ownTypes;
}
