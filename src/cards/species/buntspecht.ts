import { Card } from '../Card';
import { dataOf } from '../data';
import { condition } from '../rules';

export default new Card(dataOf('buntspecht'), {
  question: 'Meiste Bäume (Gleichstand zählt)',
  rule: condition(
    10,
    (self, forest) => forest.answeredYes(self.card),
    'meiste Bäume',
    'nicht die meisten Bäume',
  ),
});
