import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('gimpel'), {
  rule: perCard(2, 'Insekten', ofType('insekt')),
});
