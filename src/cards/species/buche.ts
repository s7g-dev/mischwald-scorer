import { Card } from '../Card';
import { dataOf } from '../data';
import { condition } from '../rules';

export default new Card(dataOf('buche'), {
  rule: condition(
    5,
    (_self, forest) => forest.treesWithBees('buche') >= 4,
    '4 oder mehr Buchen',
    'weniger als 4 Buchen',
  ),
});
