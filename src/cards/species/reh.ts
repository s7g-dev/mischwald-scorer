import { Card } from '../Card';
import { dataOf } from '../data';
import { isTree } from '../rules';

export default new Card(dataOf('reh'), {
  rule: (self, forest) => {
    const symbol = self.placed.symbol;
    if (!symbol) return { points: 0, reason: 'Baumsymbol unbekannt' };
    // a tree card shows its own species as symbol, even when the symbol classifier missed it
    const n = forest.count((entry) => (entry.placed.symbol ?? (isTree(entry) ? entry.placed.species : undefined)) === symbol);
    return { points: 3 * n, reason: `${n} Karten mit Symbol ${symbol} × 3` };
  },
});
