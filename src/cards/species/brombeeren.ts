import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('brombeeren'), {
  rule: perCard(2, 'Pflanzen', ofType('pflanze')),
});
