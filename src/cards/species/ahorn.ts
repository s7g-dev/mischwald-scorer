import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('ahorn'), {
  rule: perCard(1, 'Bäume', ofType('baum')),
});
