import type { PartKind } from '../forest/compose';
import { Card } from './Card';
import { ALL_DATA } from './data';

const supported = import.meta.glob<Card>('./species/*.ts', { eager: true, import: 'default' });

/** All cards, in file-name order; those without a rule file are unsupported. */
export const CARDS: Card[] = ALL_DATA.map((data) => supported[`./species/${data.slug}.ts`] ?? new Card(data));

export const BY_SLUG = new Map(CARDS.map((card) => [card.slug, card]));

/** The supported cards that can lie at this position, by German name. The tree cards double as the tree symbols. */
export function cardsFor(kind: PartKind): Card[] {
  const fits = ({ data }: Card) => (kind === 'tree' ? data.kind === 'tree' : data.slot.some((slot) => slot === kind));
  return CARDS.filter((card) => card.supported && fits(card)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
