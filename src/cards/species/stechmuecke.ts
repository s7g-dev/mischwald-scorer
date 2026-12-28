import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('stechmuecke'), {
  rule: perCard(1, 'Fledermäuse', ofType('fledermaus')),
});
