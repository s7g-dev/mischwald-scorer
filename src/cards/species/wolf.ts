import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('wolf'), {
  rule: perCard(5, 'Hirsche', ofType('hirsch')),
});
