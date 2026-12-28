import type { Slot } from '../forest/compose';

export type CardSet = 'base' | 'alpin' | 'waldrand' | 'entdeckungen';
export type CardType =
  | 'amphibie' | 'baum' | 'fledermaus' | 'hirsch' | 'insekt' | 'paarhufer'
  | 'pflanze' | 'pfotentier' | 'pilz' | 'schmetterling' | 'strauch' | 'vogel';

/** One file of cards/species/, described by cards/card.schema.json. */
export type CardData = {
  name: string;
  slug: string;
  set: CardSet;
  kind: 'tree' | 'shrub' | 'split';
  slot: Slot[];
  count: number;
  extra_copies: Partial<Record<CardSet, number>>;
  cost: number;
  types: CardType[];
  tree_symbol: string | { options: string[] } | { symbols: string[] };
  scoring?: { kind: string; [key: string]: unknown };
  needs_user_input: boolean;
  source: string;
  verify: string[];
  note?: string;
};

const files = import.meta.glob<CardData>('../../cards/species/*.json', { eager: true, import: 'default' });

/** All cards, in file-name order. */
export const ALL_DATA: CardData[] = Object.keys(files).sort().map((path) => files[path]);

const bySlug = new Map(ALL_DATA.map((c) => [c.slug, c]));

export function dataOf(slug: string): CardData {
  const data = bySlug.get(slug);
  if (!data) throw new Error(`unknown card slug "${slug}"`);
  return data;
}
