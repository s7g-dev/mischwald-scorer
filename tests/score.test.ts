import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/cards/catalog';
import type { Card, ForestTree } from '../src/forest/compose';
import { RULES } from '../src/score/rules';
import { score } from '../src/score/score';

const half = (species?: string, symbol?: string): Card => ({ kind: 'top', species, symbol });
const tree = (species: string, symbol?: string, halves: Partial<Record<'top' | 'bottom' | 'left' | 'right', Card[]>> = {}): ForestTree =>
  ({ tree: { kind: 'tree', species, symbol }, top: [], bottom: [], left: [], right: [], ...halves });
const sapling = (halves: Partial<Record<'top' | 'bottom' | 'left' | 'right', Card[]>> = {}): ForestTree =>
  ({ tree: { kind: 'sapling' }, top: [], bottom: [], left: [], right: [], ...halves });
const inputs = { cave: 0, mostLinden: false, mostTrees: false };
const h = (...s: string[]) => s.map((x) => half(x));

describe('rules', () => {
  it('has a rule for every base species', () => {
    const missing = CARDS.filter((c) => c.set === 'base' && !RULES[c.slug]).map((c) => c.slug);
    expect(missing).toEqual([]);
  });
});

describe('worked example from the rules (85 points)', () => {
  const forest: ForestTree[] = [
    tree('eiche', 'eiche', { top: h('grosser_fuchs'), bottom: h('fliegenpilz'), left: h('braunes_langohr'), right: h('bechsteinfledermaus') }),
    tree('ahorn', 'ahorn', { top: h('schillerfalter'), bottom: h('hirschkaefer'), left: h('mopsfledermaus'), right: h('stechmuecke') }),
    tree('douglasie', 'douglasie', { top: h('kaisermantel') }),
    tree('birke', 'birke', { top: h('habicht') }),
    tree('tanne', 'tanne', { top: [half('waldkauz', 'tanne')], bottom: h('waldameise'), left: h('feldhase', 'feldhase', 'feldhase'), right: [half('reh', 'tanne')] }),
  ];
  const s = score(forest, inputs);

  it('totals 85', () => expect(s.total).toBe(85));
  it('scores single cards', () => {
    expect(s.trees[0].tree.points).toBe(0);
    expect(s.trees[0].top[0]).toMatchObject({ points: 6 });
    expect(s.trees[1].top[0].points).toBe(0);
    expect(s.trees[1].top[0].reason).toContain('Baum 1');
    expect(s.trees[1].tree.points).toBe(5);
    expect(s.trees[4].tree.points).toBe(12);
    expect(s.trees[4].right[0].points).toBe(9);
    expect(s.trees[4].bottom[0].points).toBe(6);
    expect(s.trees[3].top[0].points).toBe(6);
    expect(s.trees[4].left.map((p) => p.points)).toEqual([3, 3, 3]);
    expect(s.trees[0].left[0].points).toBe(5);
  });
});

describe('targeted cases', () => {
  it('Buche with Holzbienen', () => {
    expect(score([tree('buche', undefined, { left: h('holzbiene') }), tree('buche', undefined, { left: h('holzbiene') })], inputs).total).toBe(10);
    expect(score([tree('buche', undefined, { left: h('holzbiene') }), tree('buche'), tree('buche')], inputs).total).toBe(15);
    expect(score([tree('buche'), tree('buche'), tree('buche')], inputs).total).toBe(0);
  });

  it('butterfly sets are scored once', () => {
    const s = score([tree('birke', undefined, { top: h('tagpfauenauge') }), tree('birke', undefined, { top: h('tagpfauenauge', 'kaisermantel'), left: h('kaisermantel', 'schillerfalter') })], inputs);
    expect(s.trees[0].top[0].points).toBe(9); // {T,K,S} = 6 and {T,K} = 3, credited to the first copy
    expect(s.trees[1].top.map((p) => p.points)).toEqual([0, 0]);
    expect(s.total).toBe(2 + 9);
  });

  it('Glühwürmchen pair is credited to the first', () => {
    const s = score([tree('birke', undefined, { bottom: h('gluehwuermchen') }), tree('birke', undefined, { bottom: h('gluehwuermchen') })], inputs);
    expect(s.trees[0].bottom[0].points).toBe(10);
    expect(s.trees[1].bottom[0]).toMatchObject({ points: 0, reason: 'bereits gezählt bei Baum 1' });
  });

  it('Erdkröte needs a partner in the same slot', () => {
    expect(score([tree('birke', undefined, { bottom: h('erdkroete', 'erdkroete') })], inputs).trees[0].bottom.map((p) => p.points)).toEqual([5, 5]);
    expect(score([tree('birke', undefined, { bottom: h('erdkroete') }), tree('birke', undefined, { bottom: h('erdkroete') })], inputs).total).toBe(2);
  });

  it('Siebenschläfer needs a bat opposite', () => {
    const t = (other: string) => tree('birke', undefined, { left: h('siebenschlaefer'), right: h(other) });
    expect(score([t('mopsfledermaus')], inputs).trees[0].left[0].points).toBe(15);
    expect(score([t('dachs')], inputs).trees[0].left[0].points).toBe(0);
  });

  it('sapling counts as tree but scores nothing and is no species', () => {
    const s = score([sapling({ top: h('habicht') }), tree('ahorn')], inputs);
    expect(s.saplings).toBe(1);
    expect(s.trees[0].tree).toMatchObject({ points: 0, reason: 'Baumsprössling' });
    expect(s.trees[1].tree.points).toBe(2); // Ahorn counts 2 trees
  });

  it('unknown and unsupported species, inputs and needs', () => {
    const s = score([tree('birke', undefined, { top: [half(undefined)], bottom: h('zirbelkiefer'), left: h('linde', 'buntspecht') })], { cave: 4, mostLinden: true, mostTrees: true });
    expect(s.trees[0].top[0]).toMatchObject({ points: 0, reason: 'Art unbekannt' });
    expect(s.trees[0].bottom[0]).toMatchObject({ points: 0, reason: 'noch nicht unterstützt' });
    expect(s.needs).toEqual({ linde: true, buntspecht: true });
    expect(s.cave).toBe(4);
    expect(s.total).toBe(1 + 3 + 10 + 4);
  });
});
