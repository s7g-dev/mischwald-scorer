import { Card } from './Card';
import { ALL_DATA } from './data';

const supported = import.meta.glob<Card>('./species/*.ts', { eager: true, import: 'default' });

/** All cards, in file-name order; those without a rule file are unsupported. */
export const CARDS: Card[] = ALL_DATA.map((data) => supported[`./species/${data.slug}.ts`] ?? new Card(data));

export const BY_SLUG = new Map(CARDS.map((card) => [card.slug, card]));
