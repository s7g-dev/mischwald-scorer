import { BY_SLUG } from '../cards/catalog';
import type { Card, ForestTree, Slot } from '../forest/compose';
import type { Inputs, Points } from './score';

/** One scored card: a tree card (no slot) or a visible half. */
export type Entry = { card: Card; types: string[]; slot?: Slot; tree: ForestTree; ti: number };
export type Ctx = { e: Entry; all: Entry[]; inputs: Inputs };
/** `group`: scored once for the whole forest; the first copy in forest order carries the points. */
export type Result = Points & { group?: string };
type Rule = (c: Ctx) => Result;
type Pred = (e: Entry) => boolean;

export const SLOTS: Slot[] = ['top', 'bottom', 'left', 'right'];
const OPPOSITE: Record<Slot, Slot> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const BUTTERFLIES = [0, 3, 6, 12, 20, 35, 55, 80];

const count = (c: Ctx, f: Pred) => c.all.filter(f).length;
const sp = (s: string): Pred => (e) => e.card.species === s && e.card.kind !== 'sapling';
const type = (t: string): Pred => (e) => e.types.includes(t);
const hare: Pred = (e) => sp('feldhase')(e) || sp('schneehase')(e);
const isTree: Pred = (e) => !e.slot && e.card.kind === 'tree';
const lookup = (table: number[], n: number) => table[Math.min(n, table.length) - 1] ?? 0;
/** Trees of a species plus Holzbienen lying on them. */
const withBees = (c: Ctx, s: string) => count(c, (e) => isTree(e) && sp(s)(e)) + count(c, (e) => sp('holzbiene')(e) && e.tree.tree.species === s && e.tree.tree.kind === 'tree');
const treeCount = (c: Ctx) => count(c, (e) => !e.slot) + count(c, sp('holzbiene'));
const distinct = (c: Ctx, f: Pred) => new Set(c.all.filter((e) => f(e) && e.card.species).map((e) => e.card.species)).size;

const none: Rule = () => ({ points: 0, reason: 'keine Punkte' });
const flat = (p: number): Rule => () => ({ points: p, reason: 'pauschal' });
const per = (p: number, what: string, f: Pred): Rule => (c) => {
  const n = count(c, f);
  return { points: p * n, reason: `${n} ${what} × ${p}` };
};
const cond = (p: number, ok: (c: Ctx) => boolean, yes: string, no: string): Rule => (c) => (ok(c) ? { points: p, reason: yes } : { points: 0, reason: no });
const grouped = (group: string, table: number[], n: (c: Ctx) => number): Rule => (c) => {
  const k = n(c);
  return { points: lookup(table, k), reason: `${k} × ${BY_SLUG.get(c.e.card.species!)?.name}`, group };
};
const eightTrees = (c: Ctx) => distinct(c, isTree) >= 8;
const threeBats = (c: Ctx) => distinct(c, type('fledermaus')) >= 3;
const bat = cond(5, threeBats, '3 Fledermausarten', 'weniger als 3 Fledermausarten');
const butterflies: Rule = (c) => {
  const tally = new Map<string, number>();
  for (const e of c.all.filter(type('schmetterling'))) tally.set(e.card.species!, (tally.get(e.card.species!) ?? 0) + 1);
  const layers = Math.max(0, ...tally.values());
  let points = 0;
  for (let k = 1; k <= layers; k++) points += lookup(BUTTERFLIES, [...tally.values()].filter((n) => n >= k).length);
  return { points, reason: `${[...tally.values()].reduce((a, b) => a + b, 0)} Schmetterlinge, ${tally.size} Arten`, group: 'schmetterling' };
};

export const RULES: Record<string, Rule> = {
  ahorn: per(1, 'Bäume', type('baum')),
  baumfarn: per(6, 'Amphibien', type('amphibie')),
  bechsteinfledermaus: bat,
  birke: flat(1),
  braunbaer: none,
  braunes_langohr: bat,
  brombeeren: per(2, 'Pflanzen', type('pflanze')),
  buche: cond(5, (c) => withBees(c, 'buche') >= 4, '4 oder mehr Buchen', 'weniger als 4 Buchen'),
  buchfink: cond(5, (c) => c.e.tree.tree.kind === 'tree' && c.e.tree.tree.species === 'buche', 'auf einer Buche', 'nicht auf einer Buche'),
  buntspecht: cond(10, (c) => c.inputs.mostTrees, 'meiste Bäume', 'nicht die meisten Bäume'),
  dachs: flat(2),
  damhirsch: per(3, 'Paarhufer', type('paarhufer')),
  douglasie: flat(5),
  eiche: cond(10, eightTrees, '8 Baumarten', 'weniger als 8 Baumarten'),
  eichelhaeher: flat(3),
  eichhoernchen: cond(5, (c) => c.e.tree.tree.kind === 'tree' && c.e.tree.tree.species === 'eiche', 'auf einer Eiche', 'nicht auf einer Eiche'),
  erdkroete: cond(5, (c) => c.all.some((o) => o !== c.e && o.tree === c.e.tree && o.slot === c.e.slot && sp('erdkroete')(o)), 'mit einer zweiten Erdkröte', 'keine zweite Erdkröte im Feld'),
  feldhase: per(1, 'Hasen', hare),
  feuersalamander: grouped('feuersalamander', [5, 15, 25], (c) => count(c, sp('feuersalamander'))),
  fliegenpilz: none,
  frischling: flat(1),
  fuchs: per(2, 'Hasen', hare),
  gimpel: per(2, 'Insekten', type('insekt')),
  gluehwuermchen: grouped('gluehwuermchen', [0, 10, 15, 20], (c) => count(c, sp('gluehwuermchen'))),
  grosser_fuchs: butterflies,
  habicht: per(3, 'Vögel', type('vogel')),
  hirschkaefer: per(1, 'Pfotentiere', type('pfotentier')),
  holzbiene: none,
  hufeisennase: bat,
  igel: per(2, 'Schmetterlinge', type('schmetterling')),
  kaisermantel: butterflies,
  kastanie: grouped('kastanie', [1, 4, 9, 16, 25, 36, 49], (c) => withBees(c, 'kastanie')),
  laubfrosch: per(5, 'Stechmücken', sp('stechmuecke')),
  linde: (c) => (c.inputs.mostLinden ? { points: 3, reason: 'meiste Linden' } : { points: 1, reason: 'nicht die meisten Linden' }),
  luchs: cond(10, (c) => count(c, sp('reh')) >= 1, 'mit Reh', 'kein Reh'),
  maulwurf: none,
  moos: cond(10, (c) => treeCount(c) >= 10, '10 oder mehr Bäume', 'weniger als 10 Bäume'),
  mopsfledermaus: bat,
  parasol: none,
  pfifferling: none,
  reh: (c) => {
    const s = c.e.card.symbol;
    if (!s) return { points: 0, reason: 'Baumsymbol unbekannt' };
    // a tree card shows its own species as symbol, even when the symbol classifier missed it
    const n = count(c, (e) => (e.card.symbol ?? (isTree(e) ? e.card.species : undefined)) === s);
    return { points: 3 * n, reason: `${n} Karten mit Symbol ${s} × 3` };
  },
  rothirsch: per(1, 'Bäume und Pflanzen', (e) => e.types.includes('baum') || e.types.includes('pflanze')),
  schillerfalter: butterflies,
  siebenschlaefer: cond(15, (c) => c.all.some((o) => o.tree === c.e.tree && o.slot === OPPOSITE[c.e.slot!] && type('fledermaus')(o)), 'Fledermaus gegenüber', 'keine Fledermaus gegenüber'),
  stechmuecke: per(1, 'Fledermäuse', type('fledermaus')),
  steinmarder: per(5, 'vollständig belegte Bäume', (e) => !e.slot && SLOTS.every((s) => e.tree[s].length > 0)),
  steinpilz: none,
  sumpfschildkroete: flat(5),
  tagpfauenauge: butterflies,
  tanne: (c) => {
    const n = SLOTS.reduce((a, s) => a + c.e.tree[s].length, 0);
    return { points: 2 * n, reason: `${n} Karten am Baum × 2` };
  },
  trauermantel: butterflies,
  waldameise: per(2, 'Karten unten am Baum', (e) => e.slot === 'bottom'),
  walderdbeeren: cond(10, eightTrees, '8 Baumarten', 'weniger als 8 Baumarten'),
  waldkauz: flat(5),
  waschbaer: none,
  wildschwein: cond(10, (c) => count(c, sp('frischling')) >= 1, 'mit Frischling', 'kein Frischling'),
  wolf: per(5, 'Hirsche', type('hirsch')),
};
