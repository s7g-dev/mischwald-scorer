import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('baumfarn'), {
  rule: perCard(6, 'Amphibien', ofType('amphibie')),
});
