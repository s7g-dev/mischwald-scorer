import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import schema from '../cards/card.schema.json';
import { CARDS, cardsFor } from '../src/cards/catalog';
import type { CardData } from '../src/cards/data';

const files = import.meta.glob<CardData>('../cards/species/*.json', { eager: true, import: 'default' });
const all = Object.values(files);
const slugs = new Set(all.map((c) => c.slug));
const trees = new Set(all.filter((c) => c.kind === 'tree').map((c) => c.slug));

describe('card files', () => {
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);

  it.each(Object.entries(files))('%s', (path, card) => {
    validate(card);
    expect(validate.errors).toBeNull();
    expect(path).toBe(`../cards/species/${card.slug}.json`);
  });

  it('refer only to existing cards', () => {
    for (const c of all) {
      const s = c.tree_symbol;
      const symbols = typeof s === 'object' ? ('options' in s ? s.options : s.symbols) : s === 'per_copy' || s === 'none' ? [] : [s];
      for (const id of symbols) expect(trees, `${c.slug} tree_symbol`).toContain(id);
      for (const [, id] of JSON.stringify(c.scoring ?? {}).matchAll(/species:(\w+)/g)) expect(slugs, `${c.slug} scoring`).toContain(id);
    }
  });
});

describe('catalog', () => {
  it('loads all 108 cards', () => {
    expect(CARDS).toHaveLength(108);
    const n = CARDS.map((c) => c.name);
    expect(n).toContain('Linde');
    expect(n).toContain('Großer Fuchs');
  });

  it('every base card is supported, no expansion card is', () => {
    const wrong = CARDS.filter((c) => c.supported !== (c.set === 'base')).map((c) => c.slug);
    expect(wrong).toEqual([]);
  });

  it('a supported card has a question exactly when needs_user_input is true', () => {
    const wrong = CARDS.filter((c) => c.supported && Boolean(c.question) !== c.data.needs_user_input).map((c) => c.slug);
    expect(wrong).toEqual([]);
  });
});

describe('cards per position', () => {
  const slugsFor = (kind: Parameters<typeof cardsFor>[0]) => cardsFor(kind).map((c) => c.slug);

  it('offers each card only where it fits', () => {
    for (const kind of ['tree', 'top', 'left', 'right'] as const) expect(slugsFor(kind)).not.toContain('erdkroete');
    expect(slugsFor('bottom')).toContain('erdkroete');
    expect(slugsFor('left')).toContain('feldhase');
    expect(slugsFor('right')).toContain('feldhase');
    expect(cardsFor('tree').every((c) => c.data.kind === 'tree')).toBe(true);
  });

  it('offers the 8 base trees and no unsupported expansion card', () => {
    expect(cardsFor('tree')).toHaveLength(8);
    for (const kind of ['tree', 'top', 'bottom', 'left', 'right'] as const) expect(cardsFor(kind).every((c) => c.supported)).toBe(true);
  });
});
