import { Card } from '../Card';
import { dataOf } from '../data';
import { condition } from '../rules';

export default new Card(dataOf('moos'), {
  rule: condition(
    10,
    (_self, forest) => forest.treeCount() >= 10,
    '10 oder mehr Bäume',
    'weniger als 10 Bäume',
  ),
});
