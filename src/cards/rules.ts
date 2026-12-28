import { SLOTS, type ForestTree } from '../forest/compose';
import type { CardEntry, Entry, Forest } from '../score/Forest';
import type { Rule } from './Card';
import type { CardType } from './data';

export type Predicate = (entry: Entry) => boolean;
type Test = (self: CardEntry, forest: Forest) => boolean;

const BUTTERFLY_TABLE = [0, 3, 6, 12, 20, 35, 55, 80];

export const ofSpecies = (slug: string): Predicate => (entry) => entry.placed.species === slug && entry.placed.kind !== 'sapling';
export const ofType = (type: CardType): Predicate => (entry) => entry.types.includes(type);
export const isHare: Predicate = (entry) => ofSpecies('feldhase')(entry) || ofSpecies('schneehase')(entry);
export const isTree: Predicate = (entry) => !entry.slot && entry.placed.kind === 'tree';
export const attachedCount = (tree: ForestTree): number => SLOTS.reduce((sum, slot) => sum + tree[slot].length, 0);

/** The half is attached to a tree card of this species (a sapling has none). */
export const onTreeOfSpecies = (slug: string): Test => (self) => self.tree.tree.kind === 'tree' && self.tree.tree.species === slug;

/** Points for the n-th entry of a table; n beyond the table stays at its cap. */
const lookup = (table: number[], n: number): number => table[Math.min(n, table.length) - 1] ?? 0;

export const noPoints: Rule = () => ({ points: 0, reason: 'keine Punkte' });

export const flat = (points: number): Rule => () => ({ points, reason: 'pauschal' });

export const perCard = (points: number, label: string, predicate: Predicate): Rule => (_self, forest) => {
  const n = forest.count(predicate);
  return { points: points * n, reason: `${n} ${label} × ${points}` };
};

export const condition = (points: number, test: Test, yes: string, no: string): Rule => (self, forest) =>
  test(self, forest) ? { points, reason: yes } : { points: 0, reason: no };

export const onceByTable = (group: string, table: number[], count: (forest: Forest) => number): Rule => (self, forest) => {
  const n = count(forest);
  return { points: lookup(table, n), reason: `${n} × ${self.card.name}`, group };
};

export const threeBatSpecies: Rule = condition(
  5,
  (_self, forest) => forest.distinctSpecies(ofType('fledermaus')) >= 3,
  '3 Fledermausarten',
  'weniger als 3 Fledermausarten',
);

export const eightTreeSpecies: Rule = condition(
  10,
  (_self, forest) => forest.distinctSpecies(isTree) >= 8,
  '8 Baumarten',
  'weniger als 8 Baumarten',
);

/** All butterflies are split into sets of different species; each set scores by its size. */
export const butterflySets: Rule = (_self, forest) => {
  const tally = new Map<string, number>();
  for (const entry of forest.entries.filter(ofType('schmetterling'))) {
    const species = entry.placed.species!;
    tally.set(species, (tally.get(species) ?? 0) + 1);
  }
  const copies = [...tally.values()];
  let points = 0;
  for (let set = 1; set <= Math.max(0, ...copies); set++) {
    points += lookup(BUTTERFLY_TABLE, copies.filter((n) => n >= set).length);
  }
  const total = copies.reduce((sum, n) => sum + n, 0);
  return { points, reason: `${total} Schmetterlinge, ${tally.size} Arten`, group: 'schmetterling' };
};
