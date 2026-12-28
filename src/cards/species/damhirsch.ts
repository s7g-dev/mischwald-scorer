import { Card } from '../Card';
import { dataOf } from '../data';
import { perCard, ofType } from '../rules';

export default new Card(dataOf('damhirsch'), {
  rule: perCard(3, 'Paarhufer', ofType('paarhufer')),
});
