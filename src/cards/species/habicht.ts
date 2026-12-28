import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('habicht'), {
  rule: perCard(3, 'Vögel', ofType('vogel')),
});
