import { describe, expect, it } from 'vitest';
import type { ForestTree, PlacedCard } from '../src/forest/compose';
import { score } from '../src/score/score';

const half = (species?: string, symbol?: string): PlacedCard => ({ kind: 'top', species, symbol });
const tree = (species: string, symbol?: string, halves: Partial<Record<'top' | 'bottom' | 'left' | 'right', PlacedCard[]>> = {}): ForestTree =>
  ({ tree: { kind: 'tree', species, symbol }, top: [], bottom: [], left: [], right: [], ...halves });
const sapling = (halves: Partial<Record<'top' | 'bottom' | 'left' | 'right', PlacedCard[]>> = {}): ForestTree =>
  ({ tree: { kind: 'sapling' }, top: [], bottom: [], left: [], right: [], ...halves });
const answers = ({ linde = false, buntspecht = false, cave = 0 } = {}) => ({ cave, answers: { linde, buntspecht } });
const h = (...s: string[]) => s.map((x) => half(x));

describe('worked example from the rules (85 points)', () => {
  const forest: ForestTree[] = [
    tree('eiche', 'eiche', { top: h('grosser_fuchs'), bottom: h('fliegenpilz'), left: h('braunes_langohr'), right: h('bechsteinfledermaus') }),
    tree('ahorn', 'ahorn', { top: h('schillerfalter'), bottom: h('hirschkaefer'), left: h('mopsfledermaus'), right: h('stechmuecke') }),
    tree('douglasie', 'douglasie', { top: h('kaisermantel') }),
    tree('birke', 'birke', { top: h('habicht') }),
    tree('tanne', 'tanne', { top: [half('waldkauz', 'tanne')], bottom: h('waldameise'), left: h('feldhase', 'feldhase', 'feldhase'), right: [half('reh', 'tanne')] }),
  ];
  const s = score(forest, answers());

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
    expect(score([tree('buche', undefined, { left: h('holzbiene') }), tree('buche', undefined, { left: h('holzbiene') })], answers()).total).toBe(10);
    expect(score([tree('buche', undefined, { left: h('holzbiene') }), tree('buche'), tree('buche')], answers()).total).toBe(15);
    expect(score([tree('buche'), tree('buche'), tree('buche')], answers()).total).toBe(0);
  });

  it('butterfly sets are scored once', () => {
    const s = score([tree('birke', undefined, { top: h('tagpfauenauge') }), tree('birke', undefined, { top: h('tagpfauenauge', 'kaisermantel'), left: h('kaisermantel', 'schillerfalter') })], answers());
    expect(s.trees[0].top[0].points).toBe(9); // {T,K,S} = 6 and {T,K} = 3, credited to the first copy
    expect(s.trees[1].top.map((p) => p.points)).toEqual([0, 0]);
    expect(s.total).toBe(2 + 9);
  });

  it('Glühwürmchen pair is credited to the first', () => {
    const s = score([tree('birke', undefined, { bottom: h('gluehwuermchen') }), tree('birke', undefined, { bottom: h('gluehwuermchen') })], answers());
    expect(s.trees[0].bottom[0].points).toBe(10);
    expect(s.trees[1].bottom[0]).toMatchObject({ points: 0, reason: 'bereits gezählt bei Baum 1' });
  });

  it('Erdkröte needs a partner in the same slot', () => {
    expect(score([tree('birke', undefined, { bottom: h('erdkroete', 'erdkroete') })], answers()).trees[0].bottom.map((p) => p.points)).toEqual([5, 5]);
    expect(score([tree('birke', undefined, { bottom: h('erdkroete') }), tree('birke', undefined, { bottom: h('erdkroete') })], answers()).total).toBe(2);
  });

  it('Siebenschläfer needs a bat opposite', () => {
    const t = (other: string) => tree('birke', undefined, { left: h('siebenschlaefer'), right: h(other) });
    expect(score([t('mopsfledermaus')], answers()).trees[0].left[0].points).toBe(15);
    expect(score([t('dachs')], answers()).trees[0].left[0].points).toBe(0);
  });

  it('sapling counts as tree but scores nothing and is no species', () => {
    const s = score([sapling({ top: h('habicht') }), tree('ahorn')], answers());
    expect(s.saplings).toBe(1);
    expect(s.trees[0].tree).toMatchObject({ points: 0, reason: 'Baumsprössling' });
    expect(s.trees[1].tree.points).toBe(2); // Ahorn counts 2 trees
  });

  it('unknown and unsupported species, inputs and needs', () => {
    const s = score([tree('birke', undefined, { top: [half(undefined)], bottom: h('zirbelkiefer'), left: h('linde', 'buntspecht') })], answers({ cave: 4, linde: true, buntspecht: true }));
    expect(s.trees[0].top[0]).toMatchObject({ points: 0, reason: 'Art unbekannt' });
    expect(s.trees[0].bottom[0]).toMatchObject({ points: 0, reason: 'noch nicht unterstützt' });
    expect(s.needs.map((c) => c.slug).sort()).toEqual(['buntspecht', 'linde']);
    expect(s.cave).toBe(4);
    expect(s.total).toBe(1 + 3 + 10 + 4);
  });
});

type Halves = Parameters<typeof sapling>[0];
/** Points of every copy of a species (tree cards and halves), in forest order. */
const pointsOf = (forest: ForestTree[], slug: string, inputs = answers()) => {
  const s = score(forest, inputs);
  return forest.flatMap((t, i) => [
    ...(t.tree.species === slug ? [s.trees[i].tree.points] : []),
    ...(['top', 'bottom', 'left', 'right'] as const).flatMap((slot) => t[slot].flatMap((c, j) => (c.species === slug ? [s.trees[i][slot][j].points] : []))),
  ]);
};
const times = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
/** `n` trees of a species; the halves lie on the first one. */
const grove = (n: number, species = 'birke', halves: Halves = {}) => times(n, (i) => tree(species, undefined, i ? {} : halves));
/** One birke carrying these halves. */
const on = (halves: Halves) => [tree('birke', undefined, halves)];

const SEVEN_SPECIES = ['birke', 'buche', 'douglasie', 'eiche', 'kastanie', 'linde', 'tanne'];
/** Always 8 trees plus a sapling: the eighth tree is either the eighth species or a duplicate. */
const mixed = (eighth: string, halves: Halves) => [...[...SEVEN_SPECIES, eighth].map((s) => tree(s, undefined, s === 'eiche' ? halves : {})), sapling()];
const bats = (third: string) => on({ left: h('mopsfledermaus', 'braunes_langohr'), right: h(third, 'dachs') });

type Case = [desc: string, forest: ForestTree[], slug: string, expected: number[], inputs?: ReturnType<typeof answers>];
const CASES: Case[] = [
  ['Moos, 9 trees', grove(9, 'birke', { bottom: h('moos') }), 'moos', [0]],
  ['Moos, 10 trees', grove(10, 'birke', { bottom: h('moos') }), 'moos', [10]],
  ['Moos, 8 trees + sapling + Holzbiene', [...grove(8, 'birke', { bottom: h('moos'), left: h('holzbiene') }), sapling()], 'moos', [10]],
  ['Eiche, 7 species', mixed('birke', {}), 'eiche', [0]],
  ['Eiche, 8 species', mixed('ahorn', {}), 'eiche', [10]],
  ['Walderdbeeren, 7 species', mixed('birke', { bottom: h('walderdbeeren') }), 'walderdbeeren', [0]],
  ['Walderdbeeren, 8 species', mixed('ahorn', { bottom: h('walderdbeeren') }), 'walderdbeeren', [10]],
  ['bats, 2 species in 3 cards', bats('mopsfledermaus'), 'mopsfledermaus', [0, 0]],
  ['bats, 3 species', bats('hufeisennase'), 'mopsfledermaus', [5]],
  ['Steinmarder, 3 of 4 slots', on({ top: h('habicht'), left: h('steinmarder'), right: h('dachs') }), 'steinmarder', [0]],
  ['Steinmarder, 4 of 4 slots', on({ top: h('habicht'), bottom: h('moos'), left: h('steinmarder'), right: h('dachs') }), 'steinmarder', [5]],
  ['Buchfink on a Buche', [tree('buche', undefined, { top: h('buchfink') })], 'buchfink', [5]],
  ['Buchfink on a Birke', [...on({ top: h('buchfink') }), tree('buche')], 'buchfink', [0]],
  ['Eichhörnchen on an Eiche', [tree('eiche', undefined, { top: h('eichhoernchen') })], 'eichhoernchen', [5]],
  ['Eichhörnchen on a Birke', [...on({ top: h('eichhoernchen') }), tree('eiche')], 'eichhoernchen', [0]],
  ['Luchs with Reh', on({ left: h('luchs'), right: h('reh') }), 'luchs', [10]],
  ['Luchs without Reh', on({ left: h('luchs'), right: h('damhirsch') }), 'luchs', [0]],
  ['Wildschwein with Frischling', on({ left: h('wildschwein'), right: h('frischling') }), 'wildschwein', [10]],
  ['Wildschwein without Frischling', on({ left: h('wildschwein'), right: h('reh') }), 'wildschwein', [0]],
  ['Wolf counts Hirsche', on({ left: h('wolf', 'wildschwein'), right: h('reh', 'damhirsch', 'rothirsch') }), 'wolf', [15]],
  ['Fuchs counts Feldhase and Schneehase', on({ left: h('fuchs', 'dachs'), right: h('feldhase', 'schneehase') }), 'fuchs', [4]],
  ['Damhirsch counts Paarhufer including itself', on({ left: h('damhirsch', 'wolf'), right: h('reh', 'frischling') }), 'damhirsch', [9]],
  ['Rothirsch counts trees, saplings and plants', [...on({ left: h('rothirsch'), bottom: h('moos'), right: h('wolf') }), sapling({ top: h('buchfink') })], 'rothirsch', [3]],
  ['Igel counts butterflies', on({ bottom: h('igel'), top: h('tagpfauenauge', 'kaisermantel'), left: h('hirschkaefer') }), 'igel', [4]],
  ['Gimpel counts insects', on({ top: h('gimpel'), left: h('holzbiene', 'dachs'), right: h('stechmuecke') }), 'gimpel', [4]],
  ['Laubfrosch counts Stechmücken', on({ bottom: h('laubfrosch'), left: h('stechmuecke', 'hirschkaefer'), right: h('stechmuecke') }), 'laubfrosch', [10]],
  ['Baumfarn counts amphibians', on({ bottom: h('baumfarn', 'erdkroete', 'laubfrosch'), left: h('hirschkaefer') }), 'baumfarn', [12]],
  ['Brombeeren count plants including themselves', on({ bottom: h('brombeeren', 'moos', 'fliegenpilz') }), 'brombeeren', [4]],
  ['Reh without symbol', [tree('birke', 'birke', { left: h('reh') })], 'reh', [0]],
  ['Reh counts a tree card with a missed symbol', on({ left: [half('reh', 'birke')], right: [half('dachs', 'birke'), half('wolf', 'tanne'), half('igel')] }), 'reh', [9]],
  ['Linde, most lindens', [tree('linde')], 'linde', [3], answers({ linde: true })],
  ['Linde, not most lindens', [tree('linde')], 'linde', [1], answers({ linde: false })],
  ['Buntspecht, most trees', on({ top: h('buntspecht') }), 'buntspecht', [10], answers({ buntspecht: true })],
  ['Buntspecht, not most trees', on({ top: h('buntspecht') }), 'buntspecht', [0], answers({ buntspecht: false })],
];

describe('thresholds, positions, conditions and counts', () => {
  it.each(CASES)('%s', (_, forest, slug, expected, inputs) => expect(pointsOf(forest, slug, inputs)).toEqual(expected));
});

const salamanders = (n: number) => times(n, () => tree('birke', undefined, { bottom: h('feuersalamander') }));
const fireflies = (n: number) => times(n, () => tree('birke', undefined, { bottom: h('gluehwuermchen') }));
const chestnuts = (n: number) => grove(n, 'kastanie');

describe('sets are scored once for the whole group', () => {
  it.each<[desc: string, forest: ForestTree[], slug: string, total: number]>([
    ...[[1, 1], [2, 4], [7, 49], [8, 49]].map(([n, p]) => [`${n} Kastanien`, chestnuts(n), 'kastanie', p] as [string, ForestTree[], string, number]),
    ['1 Kastanie + Holzbiene', grove(1, 'kastanie', { left: h('holzbiene') }), 'kastanie', 4],
    ...[5, 15, 25, 25].map((p, i) => [`${i + 1} Feuersalamander`, salamanders(i + 1), 'feuersalamander', p] as [string, ForestTree[], string, number]),
    ...[0, 10, 15, 20, 20].map((p, i) => [`${i + 1} Glühwürmchen`, fireflies(i + 1), 'gluehwuermchen', p] as [string, ForestTree[], string, number]),
  ])('%s', (_, forest, slug, total) => {
    const points = pointsOf(forest, slug);
    expect(points.reduce((a, b) => a + b, 0)).toBe(total);
    expect(points.filter((p) => p > 0).length).toBeLessThanOrEqual(1);
  });
});
