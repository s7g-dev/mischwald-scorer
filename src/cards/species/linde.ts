import { Card } from '../Card';
import { dataOf } from '../data';

export default new Card(dataOf('linde'), {
  question: 'Meiste Linden (Gleichstand zählt)',
  rule: (self, forest) =>
    forest.answeredYes(self.card)
      ? { points: 3, reason: 'meiste Linden' }
      : { points: 1, reason: 'nicht die meisten Linden' },
});
