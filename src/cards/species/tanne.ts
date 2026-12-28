import { Card } from '../Card';
import { dataOf } from '../data';
import { attachedCount } from '../rules';

export default new Card(dataOf('tanne'), {
  rule: (self) => {
    const n = attachedCount(self.tree);
    return { points: 2 * n, reason: `${n} Karten am Baum × 2` };
  },
});
